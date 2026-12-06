#!/usr/bin/env python3
"""把 legacy 下的旧入门、旧进阶、旧专家合并到新目录。

规则（2026-11-30 定）：
  tutorial/legacy/beginner/XX-mod/NN-name-beginner.md
  tutorial/legacy/advanced/XX-mod/NN-name-advanced.md
      -> tutorial/beginner/XX-mod/NN-name.md   （入门正文 + 「进阶」段 + 进阶正文）
  tutorial/legacy/expert/**                    -> tutorial/expert/**   （原样搬，重写链接）

legacy 目录不改。所有相对链接按原文件位置解析成仓库绝对路径，再映射到新位置，
所以从 engineering 深层页回指的五层 ../ 也能对。

用法：python3 scripts/merge_legacy.py [--dry-run]
"""
import argparse
import json
import os
import re
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
LEGACY = REPO / 'tutorial' / 'legacy'
BEGINNER = REPO / 'tutorial' / 'beginner'
EXPERT = REPO / 'tutorial' / 'expert'

LINK_RE = re.compile(r'\]\(([^)\s]+)\)')
HREF_RE = re.compile(r'(href=")(/legacy/[^"]+)(")')
FM_RE = re.compile(r'^---\n(.*?)\n---\n', re.S)


def split_fm(text: str):
    m = FM_RE.match(text)
    if not m:
        return {}, text, ''
    fm = {}
    for line in m.group(1).splitlines():
        if ':' in line:
            k, v = line.split(':', 1)
            fm[k.strip()] = v.strip().strip('"').strip("'")
    return fm, text[m.end():], m.group(0)


def fm_field(fm: dict, key: str):
    return fm.get(key, '')


def set_fm_title(raw_fm: str, title: str) -> str:
    """原样保留 frontmatter 块，只替换 title 行。避免重新序列化把反斜杠序列变成 YAML 转义。"""
    return re.sub(r'^(title:\s*).*$', lambda m: m.group(1) + json.dumps(title, ensure_ascii=False), raw_fm, count=1, flags=re.M)


def strip_h1(text: str):
    return re.sub(r'^#\s+.*\n+', '', text, count=1, flags=re.M)


# 旧位置 -> 新位置。用 resolve 后的字符串当键，避免 ./ 和多层 ../ 的干扰。
PATH_MAP: dict[Path, Path] = {}


def build_map():
    for mod in sorted((LEGACY / 'beginner').iterdir()):
        if not mod.is_dir():
            continue
        for f in sorted(mod.glob('*.md')):
            if f.name == 'index.md':
                PATH_MAP[f.resolve()] = BEGINNER / mod.name / 'index.md'
                continue
            new_name = re.sub(r'-beginner\.md$', '.md', f.name)
            PATH_MAP[f.resolve()] = BEGINNER / mod.name / new_name
            adv = LEGACY / 'advanced' / mod.name / f.name.replace('-beginner.md', '-advanced.md')
            if adv.exists():
                PATH_MAP[adv.resolve()] = BEGINNER / mod.name / new_name
    for f in LEGACY.joinpath('advanced').rglob('*.md'):
        if f.resolve() in PATH_MAP or f.name == 'index.md':
            continue
        # 进阶篇有、入门篇没有的（或文件名对不上），单独落到入门目录，名字去掉 -advanced
        rel = f.relative_to(LEGACY / 'advanced')
        if adv_counterpart(f) is None:
            PATH_MAP[f.resolve()] = BEGINNER / rel.parent / re.sub(r'-advanced\.md$', '.md', f.name)
    for f in LEGACY.joinpath('advanced').rglob('index.md'):
        rel = f.relative_to(LEGACY / 'advanced')
        PATH_MAP[f.resolve()] = BEGINNER / rel.parent / 'index.md'
    for f in LEGACY.joinpath('expert').rglob('*.md'):
        rel = f.relative_to(LEGACY / 'expert')
        PATH_MAP[f.resolve()] = EXPERT / rel
    # legacy 下的 beginner/advanced/expert 的 index.md（层入口）
    for layer in ('beginner', 'advanced'):
        PATH_MAP[(LEGACY / layer / 'index.md').resolve()] = BEGINNER / 'index.md'


def adv_counterpart(f: Path):
    return LEGACY / 'beginner' / f.relative_to(LEGACY / 'advanced').with_name(
        f.name.replace('-advanced.md', '-beginner.md'))


def rewrite_links(text: str, src: Path, dst: Path) -> str:
    """把 text 里所有相对链接改成从 dst 出发的相对路径，并去掉 .md 后缀。"""
    import os

    def repl(m):
        raw = m.group(1)
        if re.match(r'^[a-z]+:', raw) or raw.startswith('#'):
            return m.group(0)
        path, _, anchor = raw.partition('#')
        if not path:
            return m.group(0)
        target = (src.parent / path).resolve()
        new_target = PATH_MAP.get(target, target)
        if new_target == target and not target.exists():
            # 原来就悬空的链接，原样保留，让后面的校验报出来
            return m.group(0)
        try:
            rel = os.path.relpath(new_target, dst.parent)
        except ValueError:
            return m.group(0)
        rel = re.sub(r'\.md$', '', rel)
        if anchor:
            rel += '#' + anchor
        return f']({rel})'

    return LINK_RE.sub(repl, text)


def rewrite_hrefs(text: str) -> str:
    """CardLink / CardGrid 用的 href="/legacy/beginner/xx/yy" 绝对路径，映射到新路径。"""
    def repl(m):
        url = m.group(2)
        # /legacy/<layer>/<mod>/<file>  ->  tutorial/legacy/<layer>/<mod>/<file>.md
        rel = url[len('/legacy/'):]
        if rel.endswith('/'):
            rel += 'index'
        src = (LEGACY / (rel + '.md')).resolve()
        new = PATH_MAP.get(src)
        if new is None:
            return m.group(0)
        new_url = '/' + str(new.relative_to(REPO / 'tutorial')).replace('.md', '')
        new_url = re.sub(r'/index$', '/', new_url)
        return f'{m.group(1)}{new_url}{m.group(3)}'

    return HREF_RE.sub(repl, text)


def merge_index(src: Path, dst: Path) -> str | None:
    """模块/层入口页。入门那份当底，链接映射；标题里的「（新手篇）」之类去掉。
    进阶那份的 CardLink 列表并进「教程列表」（和入门同一篇的跳过）。"""
    if src.parent.parent.name != 'beginner':
        return None
    text = src.read_text(encoding='utf-8')
    fm, body, raw_fm = split_fm(text)
    body = rewrite_links(body, src, dst)
    text = (raw_fm + '\n' + body) if raw_fm else body
    text = rewrite_hrefs(text)
    text = re.sub(r'（新手篇）', '', text)
    text = re.sub(r'（入门）', '', text)
    return text


def merge_beginner(b: Path, a: Path | None, dst: Path) -> str:
    b_text = b.read_text(encoding='utf-8')
    b_fm, b_body, b_raw_fm = split_fm(b_text)
    a_fm = {}
    a_body = ''
    if a:
        a_text = a.read_text(encoding='utf-8')
        a_fm, a_body, _ = split_fm(a_text)
        a_body = strip_h1(a_body)
    b_body = strip_h1(b_body)

    # 入门正文里的链接按入门文件位置改
    b_body = rewrite_links(b_body, b, dst)
    if a:
        a_body = rewrite_links(a_body, a, dst)

    title = fm_field(b_fm, 'title')
    # 去掉「3.1 」这种旧编号前缀，让 sidebar 直接显示主题名
    title = re.sub(r'^\d+(\.\d+)*\s+', '', title).replace('基础', '').strip() or title
    title = title.strip() or b.stem

    head = set_fm_title(b_raw_fm, title) + '\n'
    h1 = f'\n# {title}\n\n'

    out = head + h1 + b_body.rstrip() + '\n\n'
    if a_body:
        a_title = re.sub(r'^\d+(\.\d+)*\s+', '', fm_field(a_fm, 'title')).strip()
        # 进阶开头那句「[入门篇 xxx](链接到入门页)」合并后指向自己，链接去掉只留文字
        self_link = re.escape(os.path.relpath(dst, dst.parent)).replace('.md', '')
        a_body = re.sub(r'\[([^\]]+)\]\(' + re.escape(self_link) + r'\)', r'\1', a_body)
        a_body = re.sub(r'\[([^\]]+)\]\(' + re.escape(dst.name[:-3]) + r'\)', r'\1', a_body)
        out += f'## 进阶：{a_title}\n\n' + a_body.rstrip() + '\n'
    return out


def copy_advanced_standalone(src: Path, dst: Path) -> str:
    """进阶篇里没有入门对应篇的，单独落到入门目录。"""
    text = copy_expert(src, dst)
    return text


def copy_expert(src: Path, dst: Path) -> str:
    text = src.read_text(encoding='utf-8')
    fm, body, raw_fm = split_fm(text)
    body = rewrite_links(body, src, dst)
    body = rewrite_hrefs(body)
    return (raw_fm + '\n' if raw_fm else '') + body


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--dry-run', action='store_true')
    args = ap.parse_args()
    build_map()

    # 清掉旧产物再生成，避免半截目录
    # 清掉旧产物再生成，避免半截目录。tutorial/beginner/index.md 是手写的入门册入口，留着。
    import shutil
    keep = BEGINNER / 'index.md'
    kept = keep.read_text(encoding='utf-8') if keep.exists() else None
    for d in (BEGINNER, EXPERT):
        if d.exists():
            shutil.rmtree(d)
    if kept is not None:
        BEGINNER.mkdir(parents=True, exist_ok=True)
        keep.write_text(kept, encoding='utf-8')

    stats = {'beginner': 0, 'expert': 0}
    for src, dst in sorted(PATH_MAP.items()):
        is_expert = EXPERT in dst.parents
        if is_expert:
            content = copy_expert(src, dst)
            stats['expert'] += 1
        elif src.parent.parent.name == 'advanced' and src.name != 'index.md':
            # 进阶篇：有入门对应篇的，内容已经在合并时接进入门页，这里不单独出
            if adv_counterpart(src).exists():
                continue
            content = copy_advanced_standalone(src, dst)
            stats['beginner'] += 1
        elif dst.name == 'index.md':
            content = merge_index(src, dst)
            if content is None:
                continue
            stats['beginner'] += 1
        else:
            a_path = LEGACY / 'advanced' / src.relative_to(LEGACY / 'beginner').with_name(
                src.name.replace('-beginner.md', '-advanced.md'))
            a = a_path if a_path.exists() else None
            content = merge_beginner(src, a, dst)
            stats['beginner'] += 1
        if args.dry_run:
            continue
        dst.parent.mkdir(parents=True, exist_ok=True)
        dst.write_text(content, encoding='utf-8')

    print(f"beginner: {stats['beginner']} 篇, expert: {stats['expert']} 篇")
    if args.dry_run:
        return
    # 校验：新树里所有相对链接都能落到存在的文件
    broken = []
    for f in list(BEGINNER.rglob('*.md')) + list(EXPERT.rglob('*.md')):
        for m in LINK_RE.finditer(f.read_text(encoding='utf-8')):
            raw = m.group(1)
            if re.match(r'^[a-z]+:', raw) or raw.startswith('#') or raw.startswith('/'):
                continue
            p = raw.split('#')[0]
            if not p:
                continue
            target = f.parent / p
            if not target.exists() and not target.with_suffix('.md').exists() and not (target / 'index.md').exists():
                broken.append((f.relative_to(REPO), raw))
    print(f'broken links: {len(broken)}')
    for f, raw in broken[:40]:
        print('  ', f, '->', raw)
    if broken:
        sys.exit(1)


if __name__ == '__main__':
    main()
