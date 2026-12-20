import sys

root = sys.argv[1]
new = "AI correctly predicts {pct} of Supreme Court rulings it couldn't have memorized"
edits = {
    "site/app/components/Hero.tsx": [
        (
            "AI calls {pct(headPct)} of Supreme Court cases it had never seen",
            "AI correctly predicts {pct(headPct)} of Supreme Court rulings it couldn't have memorized",
        )
    ],
    "site/index.html": [("AI calls 79% of Supreme Court cases it had never seen", new.format(pct="79%"))],
    "notes/copy.md": [("AI calls 79% of Supreme Court cases it had never seen", new.format(pct="79%"))],
}
for f, pairs in edits.items():
    p = f"{root}/{f}"
    s = open(p).read()
    for old, rep in pairs:
        n = s.count(old)
        assert n >= 1, (f, old)
        s = s.replace(old, rep)
    open(p, "w").write(s)
    print("patched", f)
