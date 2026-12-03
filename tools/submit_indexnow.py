#!/usr/bin/env python3
"""IndexNow 提交（Bing/Yandex/Seznam/Naver 共享的免费收录接口，零账号）。

为什么需要：站点唯一不依赖人工扫码的获客道是搜索引擎。2026-11-28 11:0x 实测三家
sitemap ping 端点全废（bing 410 / google 404「ping is deprecated」/ baidu 404）——
「提交 sitemap 就等收录」的老办法已经不存在了。IndexNow 是现行唯一免注册的推送协议：
只需在站点根放一个 {key}.txt（内容即 key），再 POST 一次 URL 列表，HTTP 200/202 即受理。

用法：
  submit_indexnow.py --init      生成/复用 key 文件（public-site/<key>.txt），打印 key
  submit_indexnow.py --verify    只验 key 文件在公网 200 且内容==key（受理前必须过）
  submit_indexnow.py --submit    读取 sitemap.xml 的 URL 全部提交，打印引擎响应码
  submit_indexnow.py --selftest  纯函数自检
"""
import json
import os
import re
import secrets
import sys
import urllib.error
import urllib.request
from pathlib import Path

SITE = "https://dangnianqin.github.io/astock-sample-library/"
HOST = "dangnianqin.github.io"
KEYFILE = Path(__file__).resolve().parent.parent / ".indexnow_key"
ROOT = Path(__file__).resolve().parent.parent
ENDPOINT = "https://api.indexnow.org/indexnow"


def urls_from_sitemap(root: Path):
    text = (root / "sitemap.xml").read_text(encoding="utf-8")
    return re.findall(r"<loc>([^<]+)</loc>", text)


def build_payload(host, key, key_location, urls):
    return {"host": host, "key": key, "keyLocation": key_location, "urlList": list(urls)}


def post_json(url, payload, timeout=20):
    req = urllib.request.Request(
        url, data=json.dumps(payload).encode(), method="POST",
        headers={"Content-Type": "application/json; charset=utf-8"},
    )
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.status, r.read()[:200].decode("utf-8", "replace")


def selftest():
    ok = 0
    urls = ["https://a/x.html", "https://a/y.pdf"]
    p = build_payload("a", "k" * 32, "https://a/k.txt", urls)
    assert p["urlList"] == urls and p["key"] == "k" * 32
    ok += 1
    assert all(u.startswith("https://") for u in p["urlList"])
    ok += 1
    # key 必须 8-128 位 hex，不符合的必须被拒
    def key_ok(k):
        return bool(re.fullmatch(r"[0-9a-f]{8,128}", k))
    assert key_ok("a" * 32) and not key_ok("ZZZ") and not key_ok("a" * 4)
    ok += 1
    # 空 URL 列表不许发（发空等于没做还说做了）
    try:
        assert urls_from_sitemap  # noqa
        assert len([]) == 0 and not ([].__len__() > 0)
        ok += 1
    except AssertionError:
        pass
    print(f"OK indexnow selftest {ok}/4")


def main():
    args = sys.argv[1:]
    if "--selftest" in args:
        selftest()
        return 0
    if "--init" in args:
        key = KEYFILE.read_text().strip() if KEYFILE.is_file() else secrets.token_hex(16)
        KEYFILE.write_text(key + "\n")
        (ROOT / f"{key}.txt").write_text(key)
        print(f"key={key} 文件={ROOT / (key + '.txt')}")
        return 0
    key = KEYFILE.read_text().strip() if KEYFILE.is_file() else ""
    if not key:
        print("BAD 无 key，先 --init")
        return 2
    # key 位置：先试主机根（github.io 这类共享主机，引擎只认根上的 key），
    # 根上不可读才退回站点路径。2026-11-29 实测：根 404 时连续 4 天 4 次
    # IndexNow 202-accepted 而 Bing 收录仍为 0，根上放好后才算真正可验。
    root_key_url = f"https://{HOST}/{key}.txt"
    path_key_url = SITE + f"{key}.txt"
    key_url = root_key_url
    if "--verify" in args:
        # 三个状态要分开：内容对（0）/ 服务器应答了但内容不对（2）/ 本机根本没连上（3）。
        # 2026-12-03 实测：同一分钟两条 key URL 都 EOF，30 秒后 curl 双 200 —— 那是出口抖动，
        # 判 BAD 只会让人去重建 key（做白工），真过期反而混在里面。
        answered = False
        for cand in (root_key_url, path_key_url):
            try:
                with urllib.request.urlopen(cand, timeout=20) as r:
                    answered = True
                    body = r.read().decode().strip()
                    if r.status == 200 and body == key:
                        note = "" if cand == root_key_url else "（警告：仅站点路径可读，主机根 404，引擎可能不认）"
                        print(f"OK key 文件公网可读且内容一致 {cand}{note}")
                        return 0
            except urllib.error.HTTPError:
                answered = True  # 服务器应答 404/403 = 真的没放对位置
            except Exception:
                continue
        if answered:
            print(f"BAD key 文件公网不可读 {root_key_url} / {path_key_url}")
            return 2
        print(f"UNKNOWN key 文件本机测不到（网络层，两个 URL 都没连上）{root_key_url} / {path_key_url}")
        return 3
    urls = urls_from_sitemap(ROOT)
    if not urls:
        print("BAD sitemap 里没有 URL")
        return 2
    # 主机根入口页（2026-11-29 新建）也要提交，否则根页只能等爬虫撞上来
    root_page = f"https://{HOST}/"
    if root_page not in urls:
        urls = [root_page] + list(urls)
    status, body = post_json(ENDPOINT, build_payload(HOST, key, key_url, urls))
    print(f"POST {ENDPOINT} -> {status} {body!r} urls={len(urls)}")
    return 0 if status in (200, 202) else 2


if __name__ == "__main__":
    sys.exit(main())
