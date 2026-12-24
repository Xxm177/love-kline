from app.schemas.analyze import normalize_time, time_key


def build_relation_index(messages: list[dict]) -> list[dict]:
    events = [
        (normalize_time(item["time"]), item["score"])
        for item in messages
        if item["score"] is not None
    ]
    events.sort(key=lambda event: time_key(event[0]))
    total = 0
    result = []
    for timestamp, score in events:
        total += score
        result.append({"time": timestamp, "index": total})
    return result
