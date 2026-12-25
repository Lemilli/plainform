"""Checks an uploaded picture by reading its structure. The pixels are never decoded."""

import struct
import zlib

MAX_SIDE = 4096

PNG_SIGNATURE = b"\x89PNG\r\n\x1a\n"
JPEG_START, JPEG_END = b"\xff\xd8", b"\xff\xd9"


class InvalidImage(Exception):
    def __init__(self, message: str = "This file is not a complete PNG or JPEG picture."):
        super().__init__(message)


def image_size(content: bytes, content_type: str) -> tuple[int, int]:
    """Returns the width and height of a complete file of this type, or raises InvalidImage."""
    try:
        width, height = READERS[content_type](content)
    except struct.error as error:  # the file ends too early
        raise InvalidImage from error
    if width == 0 or height == 0:
        raise InvalidImage
    if max(width, height) > MAX_SIDE:
        raise InvalidImage(f"Pictures can be up to {MAX_SIDE} pixels wide and high.")
    return width, height


# Both readers move forward in every round, and `unpack_from` refuses to read past the end.


def _png_size(content: bytes) -> tuple[int, int]:
    if not content.startswith(PNG_SIGNATURE):
        raise InvalidImage
    position, size, has_pixels = len(PNG_SIGNATURE), None, False
    while True:
        length, name = struct.unpack_from(">I4s", content, position)
        end = position + 12 + length  # length, name, data, checksum
        (checksum,) = struct.unpack_from(">I", content, end - 4)
        if zlib.crc32(content[position + 4 : end - 4]) != checksum:
            raise InvalidImage
        if (name == b"IHDR") != (size is None):  # comes first, and only once
            raise InvalidImage
        if name == b"IHDR":
            if length != 13:
                raise InvalidImage
            size = struct.unpack_from(">II", content, position + 8)
        elif name == b"IDAT":
            has_pixels = True
        elif name == b"IEND":
            if not has_pixels or end != len(content):
                raise InvalidImage
            return size
        position = end


def _jpeg_size(content: bytes) -> tuple[int, int]:
    if not content.startswith(JPEG_START) or not content.endswith(JPEG_END):
        raise InvalidImage
    position, size = len(JPEG_START), None
    while True:
        prefix, marker = struct.unpack_from(">BB", content, position)
        if prefix != 0xFF:
            raise InvalidImage
        if marker == 0xFF:  # padding before a marker
            position += 1
            continue
        if marker <= 0x01 or 0xD0 <= marker <= 0xD9:  # has no place before the pixels
            raise InvalidImage
        (length,) = struct.unpack_from(">H", content, position + 2)
        end = position + 2 + length
        if length < 2 or end >= len(content) - len(JPEG_END):
            raise InvalidImage
        if marker in (0xC0, 0xC1, 0xC2):
            depth, height, width, channels = struct.unpack_from(">BHHB", content, position + 4)
            if size or depth != 8 or channels not in (1, 3, 4) or length != 8 + 3 * channels:
                raise InvalidImage
            size = width, height
        elif 0xC3 <= marker <= 0xCF and marker != 0xC4:
            raise InvalidImage  # rare encodings that browsers cannot show
        elif marker == 0xDA:  # the pixels follow
            if size is None:
                raise InvalidImage
            return size
        position = end


READERS = {"image/png": _png_size, "image/jpeg": _jpeg_size}
