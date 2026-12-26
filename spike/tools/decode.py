"""Decode a float .xbm's first buffer (KARK = Oodle Kraken) with the game's own oo2ext dll. Read only."""
import sys, ctypes, struct, array, os

def decode(xbm, dll):
    b = open(xbm, "rb").read()
    k = b.find(b"KARK")
    if k < 0:
        raise SystemExit("no KARK buffer")
    size = struct.unpack_from("<I", b, k + 4)[0]
    comp = b[k + 8:]
    oo = ctypes.CDLL(dll)
    f = oo.OodleLZ_Decompress
    f.restype = ctypes.c_int64
    f.argtypes = [ctypes.c_char_p, ctypes.c_int64, ctypes.c_char_p, ctypes.c_int64,
                  ctypes.c_int, ctypes.c_int, ctypes.c_int, ctypes.c_void_p, ctypes.c_int64,
                  ctypes.c_void_p, ctypes.c_void_p, ctypes.c_void_p, ctypes.c_int64, ctypes.c_int]
    out = ctypes.create_string_buffer(size)
    n = f(comp, len(comp), out, size, 1, 0, 0, None, 0, None, None, None, 0, 3)
    return size, n, out.raw

if __name__ == "__main__":
    size, n, raw = decode(sys.argv[1], sys.argv[2])
    print("uncompressed", size, "decoded", n)
    open(sys.argv[3], "wb").write(raw)
    a = array.array("f"); a.frombytes(raw[: len(raw) // 4 * 4])
    for c in range(4):
        ch = a[c::4]
        s = sorted(ch)
        print("ch", c, "min %.4f p1 %.4f median %.4f p99 %.4f max %.4f" % (s[0], s[len(s)//100], s[len(s)//2], s[-len(s)//100], s[-1]))
    print("first points", [tuple(round(x, 3) for x in a[i*4:i*4+4]) for i in range(6)])
    print("last points", [tuple(round(x, 3) for x in a[-(i+1)*4:len(a)-i*4]) for i in range(3)])
    zeros = sum(1 for i in range(0, len(a), 4) if a[i] == 0 and a[i+1] == 0 and a[i+2] == 0)
    print("points at exactly 0,0,0:", zeros, "of", len(a) // 4)
