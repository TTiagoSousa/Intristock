"""Verificação rápida do simulador, sem rede nem bases de dados (para o CI).

1. Importa todos os módulos do pacote (`intristock_simulator`, com o `live`).
2. Corre o motor sobre velas de 1 minuto inventadas (um passeio aleatório com
   semente fixa) com várias estratégias que passam pelas partes principais
   (ordens num nível, parciais, reforços, ajustes do stop, preparação, regras da
   conta, futuros com liquidação e funding, depósitos, regras gerais) e vê que
   corre e que duas corridas dão exatamente o mesmo.
3. Corre o teste ao vivo (`LiveBot`) sobre as mesmas velas e vê que os trades
   fechados batem com os da simulação, também depois de ir e voltar em pickle
   (como para o processo do motor).
4. A caixa das atualizações ao vivo (`Mailbox`) junta as do mesmo minuto, e a
   leitura do ClickHouse em numpy (`load_minutes`) com um resultado a fingir.

Uso (em apps/simulator): `python scripts/smoke_check.py`. Sai com 0 se estiver tudo
bem.
"""

from __future__ import annotations

import argparse
import asyncio
import dataclasses
import hashlib
import importlib
import json
import pickle
import pkgutil
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

import numpy as np  # noqa: E402

MINUTE_MS = 60_000
DAY_MS = 86_400_000
# 2024-01-01 00:00 UTC (uma segunda)
ORIGIN_MS = 1_704_067_200_000


def import_all() -> int:
    """Importa todos os módulos do pacote; devolve quantos."""
    package = importlib.import_module("intristock_simulator")
    importlib.import_module("intristock_simulator.live")
    count = 1
    for module in pkgutil.walk_packages(package.__path__, "intristock_simulator."):
        importlib.import_module(module.name)
        count += 1
    return count


def synthetic_minutes(days: int = 30, seed: int = 7, gaps: bool = False):
    """Velas de 1 minuto de um passeio aleatório (com semente: sempre as mesmas)."""
    from intristock_simulator.market.candles import Candles

    rng = np.random.default_rng(seed)
    count = days * 1440
    returns = rng.normal(0, 0.0012, count) + 0.00002 * np.sin(np.arange(count) / 2000)
    close = 30_000 * np.exp(np.cumsum(returns))
    open_ = np.r_[close[0], close[:-1]]
    spread = np.abs(rng.normal(0, 0.0008, count)) * close
    high = np.maximum(open_, close) + spread
    low = np.minimum(open_, close) - spread
    # Aos cêntimos, como num mercado: os últimos dígitos do exp mudam entre sistemas (Windows/Linux) e um preço
    # mesmo em cima de um nível mudava um trade; arredondados, as velas são as mesmas em todo o lado
    open_, high, low, close = (np.round(a, 2) for a in (open_, high, low, close))
    volume = rng.gamma(2.0, 5.0, count)
    times = ORIGIN_MS + np.arange(count, dtype=np.int64) * MINUTE_MS
    if gaps:
        # Minutos sem negócios (como na Coinbase): tira-se ~2%
        keep = rng.random(count) > 0.02
        keep[0] = keep[-1] = True
        times, open_, high, low, close, volume = (a[keep] for a in (times, open_, high, low, close, volume))
    return Candles(times, open_, high, low, close, volume)


def _ma(kind: str, period: int, field: str = "close", offset: int = -2, **extra) -> dict:
    return {"kind": kind, "field": field, "period": period, "offset": offset, **extra}


def _price(field: str, offset: int = -2) -> dict:
    return {"kind": "price", "field": field, "offset": offset}


BASE = {
    "version": 3,
    "initialCapital": 10_000,
    "feePct": 0.1,
    "timezone": "Europe/Lisbon",
}


def strategies() -> dict[str, dict]:
    """Estratégias que passam pelas partes principais do motor."""
    cross_up = {"left": _ma("sma", 10), "operator": "cross_above", "right": _ma("sma", 40)}
    cross_down = {"left": _ma("sma", 10), "operator": "cross_below", "right": _ma("sma", 40)}
    rsi_low = {"left": _ma("rsi", 14), "operator": "lt", "right": {"kind": "number", "value": 40}}
    rsi_high = {"left": _ma("rsi", 14), "operator": "gt", "right": {"kind": "number", "value": 60}}
    above_ema = {"left": _price("close"), "operator": "gt", "right": _ma("ema", 50)}
    return {
        "cross": {
            **BASE,
            "entries": [
                {"side": "long", "conditions": [cross_up], "stopLossPct": 1.5, "takeProfitPct": 3,
                 "exits": [{"conditions": [cross_down], "price": {"kind": "market"}}]},
            ],
        },
        "levels": {
            **BASE,
            "feeEntryPct": 0.02, "feeExitPct": 0.05, "slippagePct": 0.05,
            "maxPositions": 3, "opposite": "reverse", "cooldownBars": 2, "cooldownAfter": "loss",
            "blockedTimes": [{"days": [5, 6], "from": "00:00", "to": "06:00"}],
            "entries": [
                {"side": "long", "conditions": [rsi_low], "price": _price("low"),
                 "orderBars": 3, "orderTrack": True, "orderCancel": True, "maxPositions": 2,
                 "stopLossPct": 1, "takeProfitR": 2, "maxBars": 40,
                 "partialExits": [{"closePct": 50, "r": 1, "moveStop": True}],
                 "sizing": {"mode": "risk", "value": 1}},
                {"side": "short", "conditions": [rsi_high], "match": "any", "price": _price("high"),
                 "stopLossMode": "swing", "stopLossBars": 5, "stopLossBufferPct": 0.1, "takeProfitPct": 2,
                 "breakEvenPct": 0.7, "trailingStopPct": 1.2,
                 "schedule": {"mode": "except", "rules": [{"days": [], "from": "22:00", "to": "02:00"}]}},
            ],
        },
        "rules": {
            **BASE,
            "compounding": False, "executionPrice": "first_minute_avg",
            "quantityStep": 0.0001, "minQuantity": 0.0001, "minNotional": 10,
            "depositAmount": 500, "depositEvery": "month", "depositIncrease": {"amount": 100, "every": "quarter"},
            "dailyLimits": {"maxLosses": 3, "maxLossPct": 2},
            "tradingGuards": [{"event": "lossStreak", "value": 4, "pause": {"count": 1, "unit": "days"}},
                              {"event": "stops", "value": 5, "window": {"count": 2, "unit": "days"},
                               "pause": {"count": 12, "unit": "hours"}}],
            "sizing": {"mode": "percent", "value": 50},
            "sizingRules": [{"after": "losses", "count": 2, "action": "multiply", "value": 0.5, "trades": 3},
                            {"after": "wins", "count": 2, "action": "reset"}],
            "entries": [
                {"side": "long", "conditions": [above_ema, {"conditions": [cross_up, rsi_low], "match": "any"}],
                 "setup": {"conditions": [rsi_low], "bars": 20},
                 "context": [{"kind": "lossStreak", "scope": "all", "operator": "lt", "value": 6}],
                 "stopLossPct": 1.2, "takeProfitPct": 4,
                 "stopRules": [{"trigger": "profit", "r": 1, "to": "entry"},
                               {"trigger": "always", "to": "trail", "trailPct": 1.5}],
                 "scaleIns": [{"r": 0.5, "sizePct": 50, "moveStop": False},
                              {"trigger": "conditions", "conditions": [rsi_high], "sizePct": 25}]},
            ],
        },
        "futures": {
            **BASE,
            "leverage": 5, "marginMode": "cross", "maintenanceMarginPct": 0.5,
            "funding": {"mode": "fixed", "ratePct": 0.01}, "opposite": "hedge", "maxPositions": 2,
            "excludedPeriods": [{"from": "2024-01-10", "to": "2024-01-11"}],
            "entries": [
                {"side": "long", "conditions": [cross_up], "takeProfitPct": 6, "sizing": {"mode": "percent", "value": 80}},
                {"side": "short", "conditions": [cross_down], "leverage": 10, "stopLossPct": 4,
                 "exits": [{"conditions": [rsi_low], "price": _price("low")}]},
            ],
        },
        "isolated": {
            **BASE,
            "leverage": 20, "marginMode": "isolated", "sizing": {"mode": "amount", "value": 2000},
            "entries": [
                {"side": "long", "conditions": [rsi_low], "takeProfitPct": 3,
                 "scaleIns": [{"pct": 0.3, "sizePct": 100, "moveStop": True}]},
            ],
        },
    }


def _fingerprint(trades, summary, extra=None) -> str:
    payload = {
        "trades": [dataclasses.asdict(trade) for trade in trades],
        "summary": summary,
        "extra": extra,
    }
    text = json.dumps(payload, sort_keys=True, default=lambda value: repr(value))
    return hashlib.sha256(text.encode()).hexdigest()


def run_lite(name: str, strategy: dict, minutes, timeframe: str = "15m"):
    from intristock_simulator.engine import run
    from intristock_simulator.market.candles import to_bars

    bars = to_bars(minutes, timeframe)
    start_ms = ORIGIN_MS + 3 * DAY_MS
    trades, summary, stats = run(bars, minutes, strategy, start_ms, lambda *_: None, timeframe, None, lite=True)
    return trades, summary, stats


def check_engine() -> dict[str, str]:
    results = {}
    for gaps in (False, True):
        minutes = synthetic_minutes(gaps=gaps)
        for name, strategy in strategies().items():
            label = f"{name}{'+gaps' if gaps else ''}"
            first = run_lite(name, strategy, minutes)
            second = run_lite(name, json.loads(json.dumps(strategy)), minutes)
            a = _fingerprint(first[0], first[1], first[2])
            b = _fingerprint(second[0], second[1], second[2])
            if a != b:
                raise AssertionError(f"{label}: duas corridas deram resultados diferentes")
            if not first[0]:
                raise AssertionError(f"{label}: nenhum trade (as velas inventadas deviam dar alguns)")
            results[label] = a
            print(f"  {label:<16} {len(first[0]):>4} trades  {a[:12]}")
    return results


def check_overview() -> None:
    """Os números principais (a coluna `overview`) saem de todas as estratégias: só números
    finitos, mini-linhas curtas e, sem depósitos, o índice acaba no capital final ÷ o inicial."""
    from intristock_simulator.report import overview_block

    minutes = synthetic_minutes()
    start_ms = ORIGIN_MS + 3 * DAY_MS
    for name, strategy in strategies().items():
        trades, summary, stats = run_lite(name, strategy, minutes)
        block = overview_block(trades, summary, minutes, strategy, start_ms, stats["lastSignal"])
        json.dumps(block, allow_nan=False)
        current = block["current"]
        if stats["funnel"]["signals"] and current["lastSignal"] is None:
            raise AssertionError(f"{name}: sem o último sinal")
        record = current["bestWinStreak"] if current["streakKind"] == "win" else current["worstLossStreak"]
        if current["streak"] > record or current["drawdownPct"] > 0:
            raise AssertionError(f"{name}: o estado atual está mal")
        line = block["equity"]
        if not (len(line["t"]) == len(line["strategy"]) == len(line["buyHold"])) or line["t"] != sorted(line["t"]):
            raise AssertionError(f"{name}: o gráfico do capital está mal")
        if abs(line["strategy"][-1] - summary["finalCapital"]) > 0.01 or line["buyHold"][0] != summary["initialCapital"]:
            raise AssertionError(f"{name}: o gráfico do capital não começa ou não acaba onde devia")
        cards, series = block["cards"], block["series"]
        if set(series) - set(cards):
            raise AssertionError(f"{name}: mini-linha sem cartão")
        for key, line in series.items():
            if len(line["t"]) != len(line["v"]) or len(line["t"]) > 121:
                raise AssertionError(f"{name}: a mini-linha {key} está mal")
        if not summary.get("totalDeposits"):
            expected = (summary["finalCapital"] / summary["initialCapital"] - 1) * 100
            if abs(cards["returnPct"] - expected) > 1e-6 * max(1.0, abs(expected)):
                raise AssertionError(f"{name}: o índice ({cards['returnPct']}) não bate com o capital ({expected})")
        if cards["trades"] != len(trades) or cards["days"] < 26:
            raise AssertionError(f"{name}: contagens erradas")


def check_hour_map() -> None:
    """O mapa dia da semana × hora (a coluna `hourMap`): 7 × 24 em cada hora, só números finitos,
    e as células somam os trades fechados, tanto pela entrada como pela saída."""
    from intristock_simulator.report import hour_map_block

    minutes = synthetic_minutes()
    for name, strategy in strategies().items():
        trades, _summary, _stats = run_lite(name, strategy, minutes)
        block = hour_map_block(trades)
        json.dumps(block, allow_nan=False)
        closed = sum(trade.exit_reason != "end" for trade in trades)
        for mode in ("entry", "exit"):
            grid = block[mode]
            if len(grid["cells"]) != 7 or any(len(row) != 24 for row in grid["cells"]) or len(grid["days"]) != 7:
                raise AssertionError(f"{name}: o mapa ({mode}) não é 7 × 24")
            cells = [cell for row in grid["cells"] for cell in row if cell]
            if sum(cell["n"] for cell in cells) != closed:
                raise AssertionError(f"{name}: o mapa ({mode}) não soma os trades fechados")
            if any(not 0 <= cell["win"] <= 100 or not 0 <= cell["stops"] <= 100 for cell in cells):
                raise AssertionError(f"{name}: percentagens fora de 0–100 no mapa ({mode})")


def check_hour_ranking() -> None:
    """As 6 melhores e piores combinações (a coluna `hourRanking`): só com 3 ou mais trades,
    as melhores por ordem do P&L médio, as piores da pior para cima e nenhuma nas duas."""
    from intristock_simulator.report import hour_ranking_block

    minutes = synthetic_minutes()
    for name, strategy in strategies().items():
        trades, _summary, _stats = run_lite(name, strategy, minutes)
        block = hour_ranking_block(trades)
        json.dumps(block, allow_nan=False)
        for mode in ("entry", "exit"):
            best, worst = block[mode]["best"], block[mode]["worst"]
            rows = best + worst
            if len(best) > 6 or len(worst) > 6 or any(row["n"] < 3 for row in rows):
                raise AssertionError(f"{name}: o ranking ({mode}) tem combinações a mais ou com poucos trades")
            if [row["avg"] for row in best] != sorted((row["avg"] for row in best), reverse=True):
                raise AssertionError(f"{name}: as melhores ({mode}) não estão por ordem")
            if [row["avg"] for row in worst] != sorted(row["avg"] for row in worst):
                raise AssertionError(f"{name}: as piores ({mode}) não estão da pior para cima")
            if len({(row["day"], row["hour"]) for row in rows}) != len(rows):
                raise AssertionError(f"{name}: uma combinação está nas melhores e nas piores ({mode})")
            if any(abs(row["avg"] * row["n"] - row["total"]) > 1e-6 * max(1.0, abs(row["total"])) for row in rows):
                raise AssertionError(f"{name}: o total não bate com a média ({mode})")


def check_hour_tabs() -> None:
    """Os outros separadores dos Horários (`hourEntry`, `hourExit`, `hourWeekday`,
    `hourSeasonality`, `hourNight`, `hourByEntry`): só números finitos e as contagens batem
    com os trades fechados."""
    from intristock_simulator.report import (
        hour_by_entry_block,
        hour_entry_block,
        hour_exit_block,
        hour_night_block,
        hour_seasonality_block,
        hour_weekday_block,
    )

    minutes = synthetic_minutes()
    start_ms = ORIGIN_MS + 3 * DAY_MS
    for name, strategy in strategies().items():
        trades, summary, _stats = run_lite(name, strategy, minutes)
        closed = sum(trade.exit_reason != "end" for trade in trades)
        entry = hour_entry_block(trades, strategy)
        exit_ = hour_exit_block(trades, strategy)
        weekday = hour_weekday_block(trades, strategy)
        seasonality = hour_seasonality_block(trades, summary, minutes, strategy, start_ms)
        night = hour_night_block(trades)
        by_entry = hour_by_entry_block(trades, strategy, start_ms)
        for block in (entry, exit_, weekday, seasonality, night, by_entry):
            json.dumps(block, allow_nan=False)
        if sum(row["n"] for row in entry["hours"]) != closed or sum(row["n"] for row in exit_["hours"]) != closed:
            raise AssertionError(f"{name}: as horas de entrada ou de saída não somam os trades")
        if any(sum(row["byReason"].values()) != row["n"] for row in exit_["hours"]):
            raise AssertionError(f"{name}: os motivos de saída não somam a hora")
        if sum(row["n"] for row in weekday["days"]) != closed:
            raise AssertionError(f"{name}: os dias não somam os trades")
        if sum(row["stopsOpened"] for row in weekday["days"]) != sum(row["stopsHit"] for row in weekday["days"]):
            raise AssertionError(f"{name}: os stops abertos e atingidos não batem")
        if night["night"]["n"] + night["others"]["n"] != closed:
            raise AssertionError(f"{name}: a noite e os outros não somam os trades")
        if len(seasonality["months"]) != 12 or len(seasonality["quarters"]) != 4:
            raise AssertionError(f"{name}: a sazonalidade não tem 12 meses e 4 trimestres")
        for row in by_entry["entries"]:
            if sum(hour["win"] + hour["stop"] + hour["other"] for hour in row["byHour"]) != row["n"]:
                raise AssertionError(f"{name}: as horas da entrada {row['rule']} não somam")
            if sum(cell["n"] for cell in row["blocks"] if cell) != row["n"]:
                raise AssertionError(f"{name}: os blocos da entrada {row['rule']} não somam")


def check_session_tabs() -> None:
    """As sub-abas das Sessões e gaps (`sessionWorld`, `sessionMoments`, `sessionWork`,
    `sessionWeekend`, `sessionLiquidity`): só números finitos, as contagens batem com os trades
    fechados e as regras de sessão correm no motor (a linha «como está» é a corrida normal)."""
    from intristock_simulator.market.candles import to_bars
    from intristock_simulator.report import (
        session_liquidity_block,
        session_moments_block,
        session_rules,
        session_weekend_block,
        session_work_block,
        session_world_block,
    )

    minutes = synthetic_minutes()
    start_ms = ORIGIN_MS + 3 * DAY_MS
    bars = to_bars(minutes, "15m")
    for name, strategy in strategies().items():
        trades, summary, _stats = run_lite(name, strategy, minutes)
        closed = [trade for trade in trades if trade.exit_reason != "end"]
        rules = session_rules(bars, minutes, strategy, start_ms, "15m", None, trades, summary, lambda: None)
        world = session_world_block(trades, minutes, start_ms, rules)
        moments = session_moments_block(trades, minutes, start_ms)
        work = session_work_block(trades, minutes, start_ms)
        weekend = session_weekend_block(trades, minutes, strategy, start_ms)
        liquidity = session_liquidity_block(trades, minutes, start_ms)
        for block in (world, moments, work, weekend, liquidity):
            json.dumps(block, allow_nan=False)
        if len(rules["rows"]) != 5 or rules["rows"][0]["n"] != len(trades):
            raise AssertionError(f"{name}: as regras de sessão não têm as 5 linhas ou a atual não bate")
        if sum(row["n"] for row in work["periods"]) != len(closed):
            raise AssertionError(f"{name}: os períodos do horário de trabalho não somam os trades")
        if sum(row["n"] for row in work["seasons"]) != len(closed):
            raise AssertionError(f"{name}: o inverno e o verão não somam os trades")
        if sum(row["trades"] for row in liquidity["hours"]) != len(closed):
            raise AssertionError(f"{name}: as horas da liquidez não somam os trades")
        if sum(row["trades"] for row in liquidity["sessions"]) != len(closed):
            raise AssertionError(f"{name}: as sessões da liquidez não somam os trades")
        groups = {row["group"]: row for row in weekend["groups"]}
        if groups["same_day"]["n"] + groups["cross_daily"]["n"] != len(closed):
            raise AssertionError(f"{name}: os trades do mesmo dia e os que atravessam não somam")
        if groups["long"]["n"] + groups["short"]["n"] != len(closed):
            raise AssertionError(f"{name}: as compras e as vendas não somam")
        if len(weekend["recent"]) > 180:
            raise AssertionError(f"{name}: os últimos dias da vela das 00h passam dos 180")
        for edge in world["edges"]:
            own = next(row for row in world["sessions"] if row["session"] == edge["session"])
            parts = [edge["firstPnl"], edge["lastPnl"], edge["restPnl"]]
            if own["pnl"] is not None and abs(sum(part or 0 for part in parts) - own["pnl"]) > 1e-6:
                raise AssertionError(f"{name}: a primeira, a última hora e o resto de {edge['session']} não somam")


def check_live() -> None:
    """O teste ao vivo, alimentado minuto a minuto no fim, decide como a simulação."""
    from intristock_simulator.engine import run
    from intristock_simulator.live.bot import LiveBot
    from intristock_simulator.live.exchanges import Minute
    from intristock_simulator.market.candles import Candles, to_bars

    minutes = synthetic_minutes(days=12)
    strategy = strategies()["levels"]
    start_ms = ORIGIN_MS + 3 * DAY_MS
    bot = LiveBot({"id": "smoke", "strategy": strategy, "timeframe": "15m", "start_ms": start_ms, "end_ms": None}, None)
    # O histórico menos as últimas 90 velas, que chegam uma a uma (como pelo WebSocket)
    head = len(minutes) - 90
    bot.add_closed_arrays(minutes.time[:head], minutes.open[:head], minutes.high[:head], minutes.low[:head],
                          minutes.close[:head], minutes.volume[:head])
    bot.rerun(int(minutes.time[head - 1]))
    from intristock_simulator.live.bot import rerun_in_process

    for index in range(head, len(minutes)):
        minute = Minute(int(minutes.time[index]), float(minutes.open[index]), float(minutes.high[index]),
                        float(minutes.low[index]), float(minutes.close[index]), float(minutes.volume[index]))
        if bot.on_minute(minute):
            if index % 2:
                bot.rerun(minute.time)
            else:
                # Como no serviço: o bot vai em pickle para o processo do motor e volta o que mudou
                _, result = rerun_in_process(pickle.loads(pickle.dumps(bot)), minute.time, False)
                bot.apply_engine_result(result)
    bot.close_if_quiet(int(minutes.time[-1]) + 10 * MINUTE_MS, 0)
    bot.rerun(int(minutes.time[-1]) + MINUTE_MS)
    if len(bot.times) != len(minutes):
        raise AssertionError(f"o teste ao vivo tem {len(bot.times)} minutos em vez de {len(minutes)}")
    # A mesma simulação sobre as mesmas velas: os trades fechados ao vivo têm de ser os dela
    candles = Candles(minutes.time, minutes.open, minutes.high, minutes.low, minutes.close, minutes.volume)
    trades, _, _ = run(to_bars(candles, "15m"), candles, strategy, start_ms, lambda *_: None, "15m", None,
                       lite=True, live={})
    expected = [(t.entry_rule, t.entry_time, t.exit_time, round(t.pnl, 9)) for t in trades]
    got = [(t["entryRule"], t["entryTime"], t["exitTime"], round(t["pnl"], 9)) for t in bot.state["trades"]]
    if sorted(expected) != sorted(got):
        raise AssertionError("o teste ao vivo não deu os mesmos trades que a simulação")
    print(f"  ao vivo: {len(got)} trades iguais aos da simulação, {len(bot.memory['opened'])} posições registadas")


def check_mailbox() -> None:
    from intristock_simulator.live.exchanges import Minute
    from intristock_simulator.live.service import Mailbox

    async def scenario():
        box = Mailbox()
        for close in range(500):
            box.put_nowait(("minute", Minute(60_000, 1.0, 1.0, 1.0, float(close), 0.0)))
        box.put_nowait(("connected", None))
        box.put_nowait(("minute", Minute(120_000, 1.0, 1.0, 1.0, 5.0, 0.0)))
        box.put_nowait(("minute", Minute(120_000, 1.0, 1.0, 1.0, 6.0, 0.0)))
        got = [await asyncio.wait_for(box.get(), 1) for _ in range(box.qsize())]
        return [(kind, value.close if value else None) for kind, value in got]

    got = asyncio.run(scenario())
    assert got == [("minute", 499.0), ("connected", None), ("minute", 6.0)], got


def check_clickhouse_numpy() -> None:
    from clickhouse_connect.datatypes.registry import get_from_name
    from clickhouse_connect.driver.npquery import NumpyResult

    from intristock_simulator.market import candles

    types = [get_from_name("Int64")] + [get_from_name("Float64")] * 5
    blocks = [
        [np.array([0, 60_000], np.int64)] + [np.array([1.0, 2.0])] * 5,
        [np.array([120_000], np.int64)] + [np.array([3.0])] * 5,
    ]

    class Client:
        def __init__(self, blocks):
            self.blocks = blocks

        def query_np(self, *_args, **_kwargs):
            return NumpyResult(iter(self.blocks), candles._MINUTE_COLUMNS, tuple(types),
                               [kind.np_type for kind in types]).np_result

    loaded = candles.load_minutes(Client(blocks), "x", None, None)
    assert loaded.time.tolist() == [0, 60_000, 120_000] and loaded.close.tolist() == [1.0, 2.0, 3.0]
    assert loaded.time.dtype == np.int64 and loaded.close.flags["C_CONTIGUOUS"]
    assert len(candles.load_minutes(Client([]), "x", None, None)) == 0


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--fingerprints", help="grava as impressões digitais das corridas neste ficheiro JSON")
    args = parser.parse_args()

    started = time.monotonic()
    print(f"imports: {import_all()} módulos")
    print("motor:")
    results = check_engine()
    if args.fingerprints:
        Path(args.fingerprints).write_text(json.dumps(results, indent=2, sort_keys=True), encoding="utf-8")
    check_overview()
    print("números principais: ok")
    check_hour_map()
    print("hora × dia: ok")
    check_hour_ranking()
    print("melhores e piores: ok")
    check_hour_tabs()
    print("separadores dos horários: ok")
    check_session_tabs()
    print("sub-abas das sessões e gaps: ok")
    print("ao vivo:")
    check_live()
    check_mailbox()
    print("  caixa das atualizações: ok")
    check_clickhouse_numpy()
    print("clickhouse em numpy: ok")
    print(f"ok ({time.monotonic() - started:.1f}s)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
