

def test_report_renders_colored_html_with_chart():
    import json
    from app.report import render_report
    a = json.load(open(__file__.replace("test_quantdrift.py", "report_sample.json")))
    xs = [a["reference_spot"] * (1 + p / 100) for p in range(-15, 16)]
    curve = {"x": xs, "expiry": [(-1) ** i * 1000 for i in range(len(xs))], "mtm": None}
    doc = render_report(a, "t", curve, "now", "disc")
    assert "<svg" in doc and "verdict" in doc and "tag buy" in doc and "tag sell" in doc
    assert "<script" not in doc
