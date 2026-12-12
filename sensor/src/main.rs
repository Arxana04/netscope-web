use pcap::{Capture, Device, Error, Packet};
use serde::Serialize;
use std::io::{self, BufWriter, Write};
use std::net::IpAddr;
use std::process::ExitCode;
use std::thread;
use std::time::{Duration, Instant};

const SNAPLEN: i32 = 512;
const BATCH_SIZE: usize = 128;
const BUFFER_BYTES: i32 = 2 * 1024 * 1024;
type Result<T> = std::result::Result<T, Box<dyn std::error::Error>>;

#[derive(Serialize)]
struct Address {
    ip: IpAddr,
    netmask: Option<IpAddr>,
}

#[derive(Serialize)]
struct Interface {
    name: String,
    description: Option<String>,
    up: bool,
    running: bool,
    addresses: Vec<Address>,
}

fn list_interfaces() -> Result<()> {
    let interfaces: Vec<Interface> = Device::list()?
        .into_iter()
        .map(|device| Interface {
            name: device.name,
            description: device.desc,
            up: device.flags.is_up(),
            running: device.flags.is_running(),
            addresses: device
                .addresses
                .into_iter()
                .map(|a| Address {
                    ip: a.addr,
                    netmask: a.netmask,
                })
                .collect(),
        })
        .collect();
    serde_json::to_writer(io::stdout().lock(), &interfaces)?;
    Ok(())
}

fn write_header(output: &mut impl Write, link: i32) -> io::Result<()> {
    let mut header = [0; 24];
    header[0..4].copy_from_slice(&0xa1b2c3d4_u32.to_le_bytes());
    header[4..6].copy_from_slice(&2_u16.to_le_bytes());
    header[6..8].copy_from_slice(&4_u16.to_le_bytes());
    header[16..20].copy_from_slice(&SNAPLEN.to_le_bytes());
    header[20..24].copy_from_slice(&link.to_le_bytes());
    output.write_all(&header)?;
    output.flush()
}

fn write_packet(output: &mut impl Write, packet: Packet<'_>) -> io::Result<()> {
    let header = packet.header;
    let sec = u32::try_from(header.ts.tv_sec).map_err(|_| {
        io::Error::new(
            io::ErrorKind::InvalidData,
            "Packet timestamp is outside classic PCAP range",
        )
    })?;
    let micros = u32::try_from(header.ts.tv_usec)
        .map_err(|_| io::Error::new(io::ErrorKind::InvalidData, "Invalid packet timestamp"))?;
    if micros >= 1_000_000
        || header.caplen > SNAPLEN as u32
        || packet.data.len() != header.caplen as usize
    {
        return Err(io::Error::new(
            io::ErrorKind::InvalidData,
            "Invalid libpcap record",
        ));
    }
    let mut record = [0; 16];
    record[0..4].copy_from_slice(&sec.to_le_bytes());
    record[4..8].copy_from_slice(&micros.to_le_bytes());
    record[8..12].copy_from_slice(&header.caplen.to_le_bytes());
    record[12..16].copy_from_slice(&header.len.to_le_bytes());
    output.write_all(&record)?;
    output.write_all(packet.data)
}

fn capture(name: &str) -> Result<()> {
    let device = Device::list()?
        .into_iter()
        .find(|device| device.name == name)
        .ok_or("Selected capture interface no longer exists")?;
    let mut handle = Capture::from_device(device)?
        .promisc(false)
        .snaplen(SNAPLEN)
        .buffer_size(BUFFER_BYTES)
        .timeout(80)
        .open()?
        .setnonblock()?;
    let mut output = BufWriter::with_capacity(64 * 1024, io::stdout().lock());
    let mut diagnostic = io::stderr().lock();
    let link = match handle.get_datalink().0 {
        12 => 101, // DLT_RAW in the capture API and LINKTYPE_RAW in PCAP records.
        other => other,
    };
    write_header(&mut output, link)?;
    let mut health_at = Instant::now();
    loop {
        let mut idle = false;
        for _ in 0..BATCH_SIZE {
            match handle.next_packet() {
                Ok(packet) => write_packet(&mut output, packet)?,
                Err(Error::TimeoutExpired) => {
                    idle = true;
                    break;
                }
                Err(error) => return Err(error.into()),
            }
        }
        output.flush()?;
        if Instant::now() >= health_at {
            if let Ok(stats) = handle.stats() {
                let interface = (stats.if_dropped > 0).then_some(stats.if_dropped);
                writeln!(
                    diagnostic,
                    "{}",
                    serde_json::json!({
                        "version": 1, "received": stats.received, "kernelDropped": stats.dropped,
                        "interfaceDropped": interface, "queueDropped": 0
                    })
                )?;
            }
            health_at = Instant::now() + Duration::from_secs(2);
        }
        if idle {
            thread::sleep(Duration::from_millis(8));
        }
    }
}

fn run() -> Result<()> {
    let args: Vec<String> = std::env::args().skip(1).collect();
    match args.as_slice() {
        [command] if command == "list" => list_interfaces(),
        [command, interface] if command == "capture" => {
            if io::IsTerminal::is_terminal(&io::stdout()) {
                return Err("Connect stdout to a local NetScope collector before capturing".into());
            }
            capture(interface)
        }
        _ => Err("Usage: netscope-sensor list | capture INTERFACE".into()),
    }
}

fn main() -> ExitCode {
    match run() {
        Ok(()) => ExitCode::SUCCESS,
        Err(error) => {
            eprintln!("{error}");
            ExitCode::FAILURE
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn header_has_standard_version_link_type_and_snap_length() {
        let mut output = Vec::new();
        write_header(&mut output, 1).unwrap();
        assert_eq!(output.len(), 24);
        assert_eq!(&output[..8], &[0xd4, 0xc3, 0xb2, 0xa1, 2, 0, 4, 0]);
        assert_eq!(&output[16..20], &512_u32.to_le_bytes());
        assert_eq!(&output[20..24], &1_u32.to_le_bytes());
    }

    #[test]
    fn recorded_fixture_packets_follow_the_live_record_format() {
        let fixture = concat!(
            env!("CARGO_MANIFEST_DIR"),
            "/../backend/test-fixtures/normal-browsing.pcap"
        );
        let mut capture = Capture::from_file(fixture).unwrap();
        let packet = capture.next_packet().unwrap();
        let mut output = Vec::new();
        let timestamp = packet.header.ts.tv_sec as u32;
        let wire_len = packet.header.len;
        let data = packet.data;
        write_packet(&mut output, packet).unwrap();
        assert_eq!(&output[..4], &timestamp.to_le_bytes());
        assert_eq!(&output[12..16], &wire_len.to_le_bytes());
        assert_eq!(&output[16..], data);
    }
}
