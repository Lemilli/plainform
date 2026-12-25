"""Pictures for the tests."""

import base64
import struct
import zlib


def png_chunk(name: bytes, data: bytes = b"") -> bytes:
    checksum = struct.pack(">I", zlib.crc32(name + data))
    return struct.pack(">I", len(data)) + name + data + checksum


def png_header(width: int, height: int) -> bytes:
    return png_chunk(b"IHDR", struct.pack(">IIBBBBB", width, height, 1, 0, 0, 0, 0))


def png(width: int = 16, height: int = 9, size: int | None = None) -> bytes:
    """A real black picture. `size` pads the file to that many bytes."""
    pixels = zlib.compress(bytes((1 + (width + 7) // 8) * height))
    parts = [b"\x89PNG\r\n\x1a\n", png_header(width, height), png_chunk(b"IDAT", pixels)]
    end = png_chunk(b"IEND")
    if size is not None:
        parts.append(png_chunk(b"tEXt", bytes(size - len(b"".join(parts) + end) - 12)))
    return b"".join([*parts, end])


# Both show the same 16 x 9 picture and were written by a real encoder.
JPEG = base64.b64decode(
    "/9j/4AAQSkZJRgABAQAASABIAAD/2wBDAAkJCQkJCRAJCRAWEBAQFh4WFhYWHiYeHh4eHiYuJiYmJiYmLi4uLi4uLi43"
    "Nzc3NzdAQEBAQEhISEhISEhISEj/2wBDAQsMDBIREh8RER9LMyozS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tL"
    "S0tLS0tLS0tLS0tLS0tLS0tLS0v/wAARCAAJABADASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAABQb/xAAZEAAC"
    "AwEAAAAAAAAAAAAAAAAABAUiMUH/xAAVAQEBAAAAAAAAAAAAAAAAAAAEBf/EABgRAAMBAQAAAAAAAAAAAAAAAAADBAUh"
    "/9oADAMBAAIRAxEAPwCSWgcqUC0DlRtbg+twn0XMD5Gi3h//2Q=="
)
PROGRESSIVE_JPEG = base64.b64decode(
    "/9j/4AAQSkZJRgABAQAASABIAAD/2wBDAAkJCQkJCRAJCRAWEBAQFh4WFhYWHiYeHh4eHiYuJiYmJiYmLi4uLi4uLi43"
    "Nzc3NzdAQEBAQEhISEhISEhISEj/2wBDAQsMDBIREh8RER9LMyozS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tL"
    "S0tLS0tLS0tLS0tLS0tLS0tLS0v/wgARCAAJABADASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAABAX/xAAVAQEB"
    "AAAAAAAAAAAAAAAAAAADBP/aAAwDAQACEAMQAAABkUHPnP8A/8QAFhABAQEAAAAAAAAAAAAAAAAAAAID/9oACAEBAAEF"
    "ApwTglL/xAAWEQEBAQAAAAAAAAAAAAAAAAAEAAL/2gAIAQMBAT8BIjV//8QAFhEBAQEAAAAAAAAAAAAAAAAAAwAC/9oA"
    "CAECAQE/AUfV/8QAFBABAAAAAAAAAAAAAAAAAAAAIP/aAAgBAQAGPwIf/8QAFhABAQEAAAAAAAAAAAAAAAAAYQAQ/9oA"
    "CAEBAAE/IRh0/9oADAMBAAIAAwAAABDT/8QAFREBAQAAAAAAAAAAAAAAAAAAACH/2gAIAQMBAT8Qnf/EABQRAQAAAAAA"
    "AAAAAAAAAAAAAAD/2gAIAQIBAT8QD//EABYQAQEBAAAAAAAAAAAAAAAAAAAxQf/aAAgBAQABPxCRIyy//9k="
)


def jpeg_frame(width: int, height: int, marker: int = 0xC0, depth: int = 8) -> bytes:
    return struct.pack(">BBHBHHB", 0xFF, marker, 11, depth, height, width, 1) + b"\x01\x11\x00"


JPEG_SCAN = b"\xff\xda\x00\x08\x01\x01\x00\x00\x3f\x00" + b"\x55" * 8


def jpeg(*segments: bytes) -> bytes:
    """Only the structure of a JPEG file, for sizes and broken files."""
    return b"\xff\xd8" + b"".join(segments) + b"\xff\xd9"
