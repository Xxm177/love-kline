from app.services.relation import build_relation_index
from app.services.kline_generator import generate_kline

messages = [
    {
        "time": "2025-06-01 10:00",
        "score": 1
    },
    {
        "time": "2025-06-01 11:00",
        "score": 2
    },
    {
        "time": "2025-06-01 12:00",
        "score": -1
    },
    {
        "time": "2025-06-01 13:00",
        "score": 4
    }
]

index_data = build_relation_index(messages)

assert [item["index"] for item in index_data] == [1, 3, 2, 6]

kline_data = generate_kline(index_data)

assert kline_data == [{"date": "2025-06-01", "open": 1, "high": 6, "low": 1, "close": 6}]
