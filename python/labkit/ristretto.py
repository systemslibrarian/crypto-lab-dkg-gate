"""ristretto255 in plain Python, for this classroom game only.

The kit uses it to build fresh DKG Gate ceremonies on your own computer, as the
page does with its own ristretto255 code. It follows RFC 9496 (Section 4:
SQRT_RATIO_M1, Decode, Encode, Element Derivation) and RFC 9380 (Section 5.3.1
expand_message_xmd with SHA-512, and Appendix B hash_to_ristretto255).
tests/test_kit.py checks it against the RFC 9496 test vectors in
fixtures/rfc9496-vectors.json.

It is slow and not constant-time. Do not use it to protect anything real.
"""

import hashlib

P = 2**255 - 19
L = 2**252 + 27742317777372353535851937790883648493  # the group order

# RFC 9496, Section 4.1
D = 37095705934669439343138083508754565189542113879843219016388785533085940283555
SQRT_M1 = 19681161376707505956807079304988542015446066515923890162744021073123829784752
SQRT_AD_MINUS_ONE = 25063068953384623474111414158702152701244531502492656460079210482610430750235
INVSQRT_A_MINUS_D = 54469307008909316920995813868745141605393597292927456921205312896311721017578
ONE_MINUS_D_SQ = 1159843021668779879193775521855586647937357759715417654439879720876111806838
D_MINUS_ONE_SQ = 40440834346308536858101042469323190826248399146238708352240133220865137265952
D2 = 2 * D % P


def _is_negative(x):
    return x % P & 1


def _abs(x):
    x %= P
    return P - x if x & 1 else x


def sqrt_ratio_m1(u, v):
    """RFC 9496, Section 4.2. Returns (was_square, r)."""
    u %= P
    v %= P
    v3 = v * v % P * v % P
    v7 = v3 * v3 % P * v % P
    r = u * v3 % P * pow(u * v7 % P, (P - 5) // 8, P) % P
    check = v * r % P * r % P
    correct = check == u
    flipped = check == (-u) % P
    flipped_i = check == (-u * SQRT_M1) % P
    if flipped or flipped_i:
        r = SQRT_M1 * r % P
    return correct or flipped, _abs(r)


class Point:
    """A group element in extended coordinates (x, y, z, t) on the Edwards curve."""

    __slots__ = ("x", "y", "z", "t")

    def __init__(self, x, y, z, t):
        self.x, self.y, self.z, self.t = x, y, z, t

    def __add__(self, other):
        a = (self.y - self.x) * (other.y - other.x) % P
        b = (self.y + self.x) * (other.y + other.x) % P
        c = self.t * D2 % P * other.t % P
        d = 2 * self.z * other.z % P
        e, f, g, h = b - a, d - c, d + c, b + a
        return Point(e * f % P, g * h % P, f * g % P, e * h % P)

    def double(self):
        a = self.x * self.x % P
        b = self.y * self.y % P
        c = 2 * self.z * self.z % P
        e = ((self.x + self.y) * (self.x + self.y) - a - b) % P
        g = b - a
        f = g - c
        h = -a - b
        return Point(e * f % P, g * h % P, f * g % P, e * h % P)

    def __mul__(self, scalar):
        scalar %= L
        result = IDENTITY
        addend = self
        while scalar:
            if scalar & 1:
                result = result + addend
            addend = addend.double()
            scalar >>= 1
        return result

    __rmul__ = __mul__

    def __eq__(self, other):
        """RFC 9496, Section 4.3.3."""
        return (self.x * other.y - self.y * other.x) % P == 0 or (self.y * other.y - self.x * other.x) % P == 0

    def __hash__(self):
        return hash(self.encode())

    def encode(self):
        """RFC 9496, Section 4.3.2: the 32-byte encoding."""
        x0, y0, z0, t0 = self.x % P, self.y % P, self.z % P, self.t % P
        u1 = (z0 + y0) * (z0 - y0) % P
        u2 = x0 * y0 % P
        _, invsqrt = sqrt_ratio_m1(1, u1 * u2 % P * u2 % P)
        den1 = invsqrt * u1 % P
        den2 = invsqrt * u2 % P
        z_inv = den1 * den2 % P * t0 % P
        if _is_negative(t0 * z_inv):
            x, y = y0 * SQRT_M1 % P, x0 * SQRT_M1 % P
            den_inv = den1 * INVSQRT_A_MINUS_D % P
        else:
            x, y, den_inv = x0, y0, den2
        if _is_negative(x * z_inv):
            y = -y % P
        s = _abs(den_inv * (z0 - y))
        return s.to_bytes(32, "little")

    def hex(self):
        return self.encode().hex()


IDENTITY = Point(0, 1, 1, 0)


class FixedBase:
    """Faster multiples of one fixed point: a table of point * 2**i, then one addition per set bit."""

    def __init__(self, point):
        self.point = point
        self.table = []
        for _ in range(253):
            self.table.append(point)
            point = point.double()

    def __mul__(self, scalar):
        scalar %= L
        result = IDENTITY
        index = 0
        while scalar:
            if scalar & 1:
                result = result + self.table[index]
            scalar >>= 1
            index += 1
        return result

    __rmul__ = __mul__


def decode(data):
    """RFC 9496, Section 4.3.1. Raises ValueError for an invalid encoding."""
    if not isinstance(data, (bytes, bytearray)) or len(data) != 32:
        raise ValueError("a ristretto255 encoding has exactly 32 bytes")
    s = int.from_bytes(data, "little")
    if s >= P or _is_negative(s):
        raise ValueError("invalid ristretto255 encoding")
    ss = s * s % P
    u1 = (1 - ss) % P
    u2 = (1 + ss) % P
    u2_sqr = u2 * u2 % P
    v = (-(D * u1 % P * u1) - u2_sqr) % P
    was_square, invsqrt = sqrt_ratio_m1(1, v * u2_sqr % P)
    den_x = invsqrt * u2 % P
    den_y = invsqrt * den_x % P * v % P
    x = _abs(2 * s * den_x)
    y = u1 * den_y % P
    t = x * y % P
    if not was_square or _is_negative(t) or y == 0:
        raise ValueError("invalid ristretto255 encoding")
    return Point(x, y, 1, t)


def _map(data):
    """The MAP function of RFC 9496, Section 4.3.4, on 32 bytes."""
    t = int.from_bytes(data, "little") % 2**255 % P
    r = SQRT_M1 * t % P * t % P
    u = (r + 1) * ONE_MINUS_D_SQ % P
    v = (-1 - r * D) * (r + D) % P
    was_square, s = sqrt_ratio_m1(u, v)
    if not was_square:
        s = -_abs(s * t) % P
        c = r
    else:
        c = P - 1
    n = (c * (r - 1) % P * D_MINUS_ONE_SQ - v) % P
    w0 = 2 * s * v % P
    w1 = n * SQRT_AD_MINUS_ONE % P
    w2 = (1 - s * s) % P
    w3 = (1 + s * s) % P
    return Point(w0 * w3 % P, w2 * w1 % P, w1 * w3 % P, w0 * w2 % P)


def from_uniform_bytes(data):
    """RFC 9496, Section 4.3.4: element derivation from 64 bytes."""
    if len(data) != 64:
        raise ValueError("element derivation takes exactly 64 bytes")
    return _map(data[:32]) + _map(data[32:])


def expand_message_xmd_sha512(msg, dst, length):
    """RFC 9380, Section 5.3.1, with H = SHA-512."""
    if length > 255 * 64 or len(dst) > 255:
        raise ValueError("expand_message_xmd: input too long")
    ell = -(-length // 64)
    dst_prime = dst + bytes([len(dst)])
    b0 = hashlib.sha512(bytes(128) + msg + length.to_bytes(2, "big") + b"\x00" + dst_prime).digest()
    blocks = [hashlib.sha512(b0 + b"\x01" + dst_prime).digest()]
    for i in range(2, ell + 1):
        mixed = bytes(a ^ b for a, b in zip(b0, blocks[-1]))
        blocks.append(hashlib.sha512(mixed + bytes([i]) + dst_prime).digest())
    return b"".join(blocks)[:length]


def hash_to_ristretto255(msg, dst):
    """RFC 9380, Appendix B, with expand_message_xmd and SHA-512."""
    return from_uniform_bytes(expand_message_xmd_sha512(msg, dst, 64))


# The canonical generator, from its encoding in RFC 9496, Section 4.
BASE = decode(bytes.fromhex("e2f2ae0a6abc4e71a884a961c500515f58e30b6aa582dd8db6a65945e08d2d76"))
