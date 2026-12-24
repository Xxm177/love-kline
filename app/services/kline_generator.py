from app.schemas.analyze import normalize_time, time_key


def generate_kline(index_data: list[dict]) -> list[dict]:
    events = [(normalize_time(pt["time"]), pt["index"]) for pt in index_data]
    events.sort(key=lambda event: time_key(event[0]))
    bars = []
    for timestamp, value in events:
        day = timestamp[:10]
        if not bars or bars[-1]["date"] != day:
            bars.append({"date": day, "open": value, "high": value, "low": value, "close": value})
        else:
            bar = bars[-1]
            bar["high"] = max(bar["high"], value)
            bar["low"] = min(bar["low"], value)
            bar["close"] = value
    return bars
