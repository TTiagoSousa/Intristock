"""Sessões e gaps → Horário de trabalho: os trades pela hora de Lisboa a que abriram, no
horário de trabalho (segunda a sexta, 09h–18h) e fora dele, a hora de inverno contra a de
verão e os trades por hora nos dias úteis e ao fim de semana.

Os períodos são da semana de Lisboa: trabalho (dias úteis 09h–18h), manhã (07h–09h), fim de
tarde e noite (18h–24h), madrugada (00h–07h) e fim de semana (sábado e domingo). «Horas» é a
parte da semana que cada um ocupa e «/100 h» os trades por cada 100 horas desse período no
tempo da simulação. Inverno e verão: Lisboa em UTC+0 ou UTC+1 à hora de entrada; `better`
diz qual rende mais por trade quando a diferença conta (as duas com pelo menos `MIN_TRADES`
e mais de `R_GAP` de expectancy em R, ou, sem stops, `WIN_GAP` pontos de win rate). Por hora,
a média de trades por dia útil e por dia de fim de semana. O ecrã só desenha.
"""

import numpy as np

from ..engine.models import Trade
from ..market.candles import Candles
from .hours_common import ZONE, closed, expectancy_r, local, win_rate
from .sessions_common import HOUR_MS, mean_pnl, money, zone_fields

WORK_FROM, WORK_TO = 9, 18
PERIODS = ("work", "morning", "evening", "night", "weekend")
WEEK_HOURS = {"work": 45, "morning": 10, "evening": 30, "night": 35, "weekend": 48}
MIN_TRADES = 20
R_GAP = 0.1
WIN_GAP = 5.0


def _period(hour: int, weekday: int) -> str:
    if weekday >= 5:
        return "weekend"
    if WORK_FROM <= hour < WORK_TO:
        return "work"
    if 7 <= hour < WORK_FROM:
        return "morning"
    if hour >= WORK_TO:
        return "evening"
    return "night"


def _season(trades: list[Trade], name: str) -> dict:
    return {
        "season": name,
        "offset": 0 if name == "winter" else 1,
        "n": len(trades),
        "win": win_rate(trades),
        "r": expectancy_r(trades),
        "expectancy": mean_pnl(trades),
        "pnl": money(trades),
    }


def _better(winter: dict, summer: dict) -> str | None:
    if winter["n"] < MIN_TRADES or summer["n"] < MIN_TRADES:
        return None
    if winter["r"] is not None and summer["r"] is not None:
        gap = summer["r"] - winter["r"]
        return None if abs(gap) <= R_GAP else ("summer" if gap > 0 else "winter")
    gap = (summer["win"] or 0) - (winter["win"] or 0)
    return None if abs(gap) <= WIN_GAP else ("summer" if gap > 0 else "winter")


def session_work_block(trades: list[Trade], minutes: Candles, start_ms: int) -> dict:
    """O bloco gravado em `SimulationRun.sessionWork`."""
    done = closed(trades)
    end_ms = int(minutes.time[-1]) + 60_000
    hours = np.arange(start_ms // HOUR_MS * HOUR_MS, end_ms, HOUR_MS, dtype=np.int64)
    hour_of, _, day_of = zone_fields(hours, ZONE)
    span = {name: 0 for name in PERIODS}
    for hour, day in zip(hour_of, day_of):
        span[_period(int(hour), int(day))] += 1
    # Os dias de Lisboa do período (uma hora de cada dia chega: o dia muda à meia-noite local)
    days = {local(int(ms)).date() for ms, hour in zip(hours, hour_of) if hour == 12}
    weekdays = sum(day.weekday() < 5 for day in days)
    weekend_days = len(days) - weekdays

    by_period: dict[str, list[Trade]] = {name: [] for name in PERIODS}
    seasons: dict[str, list[Trade]] = {"winter": [], "summer": []}
    per_hour = [[0, 0] for _ in range(24)]
    for trade in done:
        moment = local(trade.entry_time)
        by_period[_period(moment.hour, moment.weekday())].append(trade)
        seasons["winter" if moment.utcoffset().total_seconds() == 0 else "summer"].append(trade)
        per_hour[moment.hour][1 if moment.weekday() >= 5 else 0] += 1

    periods = [
        {
            "period": name,
            "weekPct": WEEK_HOURS[name] / 168 * 100,
            "n": len(by_period[name]),
            "per100h": len(by_period[name]) / span[name] * 100 if span[name] else None,
            "win": win_rate(by_period[name]),
            "pnl": money(by_period[name]),
        }
        for name in PERIODS
    ]
    winter, summer = _season(seasons["winter"], "winter"), _season(seasons["summer"], "summer")
    return {
        "total": len(done),
        "workFrom": WORK_FROM,
        "workTo": WORK_TO,
        "periods": periods,
        "seasons": [winter, summer],
        "better": _better(winter, summer),
        "weekdays": weekdays,
        "weekendDays": weekend_days,
        "hours": [
            {
                "hour": hour,
                "weekday": weekday / weekdays if weekdays else None,
                "weekend": weekend / weekend_days if weekend_days else None,
            }
            for hour, (weekday, weekend) in enumerate(per_hour)
        ],
    }
