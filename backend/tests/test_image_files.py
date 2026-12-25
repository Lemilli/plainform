import struct
import time

import pytest

from forms.image_files import InvalidImage, image_size
from tests.pictures import (
    JPEG,
    JPEG_SCAN,
    PROGRESSIVE_JPEG,
    jpeg,
    jpeg_frame,
    png,
    png_chunk,
    png_header,
)

SIGNATURE = b"\x89PNG\r\n\x1a\n"
PIXELS = png_chunk(b"IDAT", b"x")
END = png_chunk(b"IEND")
FRAME = jpeg_frame(16, 9)


@pytest.mark.parametrize(
    ("content", "content_type", "size"),
    [
        (png(16, 9), "image/png", (16, 9)),
        (png(1, 4096), "image/png", (1, 4096)),
        (JPEG, "image/jpeg", (16, 9)),
        (PROGRESSIVE_JPEG, "image/jpeg", (16, 9)),
        (jpeg(jpeg_frame(4096, 1), JPEG_SCAN), "image/jpeg", (4096, 1)),
        (jpeg(b"\xff\xff\xff" + FRAME, JPEG_SCAN), "image/jpeg", (16, 9)),  # padding
    ],
)
def test_size_of_a_real_picture(content, content_type, size):
    assert image_size(content, content_type) == size


@pytest.mark.parametrize(
    ("content", "content_type"), [(png(4097, 1), "image/png"), (png(1, 4097), "image/png")]
    + [(jpeg(jpeg_frame(*size), JPEG_SCAN), "image/jpeg") for size in ((4097, 1), (1, 65535))],
)  # fmt: skip
def test_too_many_pixels(content, content_type):
    with pytest.raises(InvalidImage, match="4096 pixels"):
        image_size(content, content_type)


@pytest.mark.parametrize(
    ("content", "content_type"),
    [(png(), "image/png"), (JPEG, "image/jpeg"), (PROGRESSIVE_JPEG, "image/jpeg")],
)
def test_a_file_cut_off_anywhere(content, content_type):
    for length in range(len(content)):
        with pytest.raises(InvalidImage):
            image_size(content[:length], content_type)
    with pytest.raises(InvalidImage):
        image_size(content + b"<script>", content_type)


BAD_PNGS = {
    "a JPEG": JPEG,
    "text": b"<svg xmlns='http://www.w3.org/2000/svg'/>",
    "only the start and the end": SIGNATURE + END,
    "no pixels": SIGNATURE + png_header(1, 1) + END,
    "no header": SIGNATURE + PIXELS + END,
    "the header later": SIGNATURE + PIXELS + png_header(1, 1) + END,
    "two headers": SIGNATURE + png_header(1, 1) * 2 + PIXELS + END,
    "a short header": SIGNATURE + png_chunk(b"IHDR", b"\x00" * 8) + PIXELS + END,
    "no width": png(0, 1),
    "no height": png(1, 0),
    "a wrong checksum": png().replace(b"IDAT", b"IDAt"),
    "a huge chunk": SIGNATURE + png_header(1, 1) + b"\xff\xff\xff\xffIDAT" + b"x" * 50 + END,
    "a second picture": png() + png(),
}
BAD_JPEGS = {
    "a PNG": png(),
    "only the start and the end": jpeg(),
    "no frame": jpeg(JPEG_SCAN),
    "no pixels": jpeg(FRAME),
    "an empty scan": jpeg(FRAME, JPEG_SCAN[:10]),
    "two frames": jpeg(FRAME, FRAME, JPEG_SCAN),
    "no width": jpeg(jpeg_frame(0, 1), JPEG_SCAN),
    "no height": jpeg(jpeg_frame(1, 0), JPEG_SCAN),
    "12 bits per color": jpeg(jpeg_frame(1, 1, depth=12), JPEG_SCAN),
    "a lossless frame": jpeg(jpeg_frame(1, 1, marker=0xC3), JPEG_SCAN),
    "an arithmetic frame": jpeg(jpeg_frame(1, 1, marker=0xC9), JPEG_SCAN),
    "a frame with a wrong length": jpeg(b"\xff\xc0\x00\x08" + FRAME[4:], JPEG_SCAN),
    "a segment of length 0": jpeg(b"\xff\xe0\x00\x00", FRAME, JPEG_SCAN),
    "a segment past the end": jpeg(b"\xff\xe0\xff\xff", FRAME, JPEG_SCAN),
    "bytes between segments": jpeg(b"\x00", FRAME, JPEG_SCAN),
    "an early end": jpeg(b"\xff\xd9", FRAME, JPEG_SCAN),
    "only padding": jpeg(b"\xff" * 100),
}


@pytest.mark.parametrize("content", BAD_PNGS.values(), ids=BAD_PNGS)
def test_bad_png(content):
    with pytest.raises(InvalidImage, match="not a complete"):
        image_size(content, "image/png")


@pytest.mark.parametrize("content", BAD_JPEGS.values(), ids=BAD_JPEGS)
def test_bad_jpeg(content):
    with pytest.raises(InvalidImage, match="not a complete"):
        image_size(content, "image/jpeg")


def test_the_slowest_files_are_still_quick():
    limit = 2 * 1024 * 1024
    tiny_segment = struct.pack(">BBH", 0xFF, 0xE0, 2)
    start = time.perf_counter()
    for content, content_type in (
        (SIGNATURE + png_header(1, 1) + png_chunk(b"tEXt") * (limit // 12), "image/png"),
        (jpeg(b"\xff" * limit), "image/jpeg"),
        (jpeg(tiny_segment * (limit // 4)), "image/jpeg"),
    ):
        with pytest.raises(InvalidImage):
            image_size(content, content_type)
    assert time.perf_counter() - start < 5
