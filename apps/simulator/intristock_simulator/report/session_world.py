"""Sessões e gaps → Sessões mundiais: os trades pela sessão aberta na hora de entrada, a
primeira e a última hora de cada sessão e as regras de sessão corridas no motor.

Cada sessão está na hora local da cidade, com a mudança de hora, de segunda a sexta: Sydney,
Londres e Nova Iorque das 08h às 17h, Tóquio das 09h às 18h. Numa sobreposição (Londres +
Nova Iorque, Sydney + Tóquio) o trade conta nas duas e na linha dela. A volatilidade é a
variação média, em valor absoluto, das horas da sessão. As horas em UTC de cada uma são as
que houve no período (uma ou duas, com a mudança de hora). O ecrã só desenha.
"""

from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

import numpy as np

from ..engine.models import Trade
from ..market.candles import Candles
from .hours_common import closed, mean
from .sessions_common import DAY_MS, Hourly, hour_change, hourly, mean_pnl, money, stops, zone_fields, zoned

# (nome, fuso, primeira hora, hora do fim)
CITIES = (
    ("sydney", "Australia/Sydney", 8, 17),
    ("tokyo", "Asia/Tokyo", 9, 18),
    ("london", "Europe/London", 8, 17),
    ("new_york", "America/New_York", 8, 17),
)
OVERLAPS = (("london", "new_york"), ("sydney", "tokyo"))
EDGES = ("london", "new_york", "tokyo", "sydney")


def _inside(trades: list[Trade], name: str) -> list[bool]:
    _, zone, first, end = next(city for city in CITIES if city[0] == name)
    zone = ZoneInfo(zone)
    flags = []
    for trade in trades:
        moment = zoned(trade.entry_time, zone)
        flags.append(moment.weekday() < 5 and first <= moment.hour < end)
    return flags


def _hours_mask(candles: Hourly, name: str) -> np.ndarray:
    _, zone, first, end = next(city for city in CITIES if city[0] == name)
    hour, _, day = zone_fields(candles.time, ZoneInfo(zone))
    return (day < 5) & (hour >= first) & (hour < end)


def _interval(name: str, day: datetime) -> tuple[int, int]:
    """A sessão de uma cidade num dia local, em ms UTC."""
    _, zone, first, end = next(city for city in CITIES if city[0] == name)
    zone = ZoneInfo(zone)
    begin = datetime(day.year, day.month, day.day, first, tzinfo=zone)
    finish = datetime(day.year, day.month, day.day, end, tzinfo=zone)
    return int(begin.timestamp() * 1000), int(finish.timestamp() * 1000)


def _utc_hours(names: tuple[str, ...], start_ms: int, end_ms: int) -> list[dict]:
    """As horas UTC da sessão (ou da sobreposição) numa quarta de cada semana do período,
    sem repetir: uma ou duas, com a mudança de hora."""
    seen: list[dict] = []
    moment = (start_ms // DAY_MS + (2 - (start_ms // DAY_MS + 3) % 7) % 7) * DAY_MS + DAY_MS // 2
    while moment < end_ms or not seen:
        intervals = []
        for name in names:
            _, zone, _, _ = next(city for city in CITIES if city[0] == name)
            local_day = zoned(moment, ZoneInfo(zone))
            intervals.append([_interval(name, local_day + timedelta(days=shift)) for shift in (-1, 0, 1)])
        if len(intervals) == 1:
            begin, finish = intervals[0][1]
        else:
            pairs = [
                (max(a[0], b[0]), min(a[1], b[1]))
                for a in intervals[0]
                for b in intervals[1]
                if min(a[1], b[1]) > max(a[0], b[0])
            ]
            if not pairs:
                moment += 7 * DAY_MS
                if moment >= end_ms and not seen:
                    return []
                continue
            begin, finish = min(pairs, key=lambda pair: abs(pair[0] - moment))
        hours = {
            "from": datetime.fromtimestamp(begin / 1000, tz=timezone.utc).hour,
            "to": datetime.fromtimestamp(finish / 1000, tz=timezone.utc).hour,
        }
        if hours not in seen:
            seen.append(hours)
        moment += 7 * DAY_MS
    return seen


def _row(name: str, members: tuple[str, ...], trades: list[Trade], flags: list[bool], volatility, utc) -> dict:
    own = [trade for trade, flag in zip(trades, flags) if flag]
    return {
        "session": name,
        "members": list(members),
        "utc": utc,
        "n": len(own),
        "win": sum(trade.pnl > 0 for trade in own) / len(own) * 100 if own else None,
        "stops": stops(own),
        "pnl": money(own),
        "expectancy": mean_pnl(own),
        "volatility": volatility,
    }


def _edges(trades: list[Trade], name: str, flags: list[bool]) -> dict:
    """A primeira e a última hora da sessão e o resto dela."""
    _, zone, first, end = next(city for city in CITIES if city[0] == name)
    zone = ZoneInfo(zone)
    opening, closing, rest = [], [], []
    for trade, flag in zip(trades, flags):
        if not flag:
            continue
        hour = zoned(trade.entry_time, zone).hour
        (opening if hour == first else closing if hour == end - 1 else rest).append(trade)
    return {
        "session": name,
        "first": first,
        "last": end - 1,
        "firstN": len(opening),
        "firstPnl": money(opening),
        "lastN": len(closing),
        "lastPnl": money(closing),
        "restPnl": money(rest),
    }


def session_world_block(trades: list[Trade], minutes: Candles, start_ms: int, rules: dict | None) -> dict:
    """O bloco gravado em `SimulationRun.sessionWorld`. `rules` vem das corridas do motor
    (`session_rules`)."""
    done = closed(trades)
    end_ms = int(minutes.time[-1]) + 60_000
    candles = hourly(minutes, start_ms)
    change = np.abs(hour_change(candles))
    flags = {name: _inside(done, name) for name, *_ in CITIES}
    masks = {name: _hours_mask(candles, name) for name, *_ in CITIES}

    def volatility(mask: np.ndarray) -> float | None:
        return mean([float(value) for value in change[mask]])

    sessions = [
        _row(name, (name,), done, flags[name], volatility(masks[name]), _utc_hours((name,), start_ms, end_ms))
        for name, *_ in CITIES
    ]
    for pair in OVERLAPS:
        both = [a and b for a, b in zip(flags[pair[0]], flags[pair[1]])]
        sessions.append(
            _row("+".join(pair), pair, done, both, volatility(masks[pair[0]] & masks[pair[1]]),
                 _utc_hours(pair, start_ms, end_ms))
        )
    return {
        "total": len(done),
        "sessions": sessions,
        "edges": [_edges(done, name, flags[name]) for name in EDGES],
        "rules": rules,
    }
