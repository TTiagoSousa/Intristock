"""Visão geral → Números principais: os 12 cartões e a mini-linha de cada um.

O que é do capital vem do índice de performance: o capital de cada dia UTC (o que já
fechou mais as posições abertas ao fecho do dia) e o retorno de cada dia sem os
depósitos. Anualizado a 365 dias e sem taxa sem risco. O resto vem dos trades.
"""

import math

import numpy as np

from ..engine.capital import _deposits
from ..engine.models import Trade
from ..market.candles import Candles

DAY_MS = 86_400_000
YEAR_DAYS = 365
MONTH_DAYS = 365.25 / 12
# As janelas das linhas a rolar
SHARPE_WINDOW = 90
ROLLING_WINDOW = 30
# Os pontos de cada mini-linha, no máximo
SERIES_POINTS = 120
# O gráfico do capital: um ponto por semana
WEEK_DAYS = 7


def _boundaries(start_ms: int, end_ms: int) -> np.ndarray:
    """O início e o fecho de cada dia UTC do período: o início, cada meia-noite pelo
    meio e o fim (um dia a meio no fim conta)."""
    first = (start_ms // DAY_MS + 1) * DAY_MS
    middle = np.arange(first, end_ms, DAY_MS, dtype=np.int64)
    return np.concatenate(([start_ms], middle, [end_ms])).astype(np.int64)


def _closes_at(minutes: Candles, times: np.ndarray) -> np.ndarray:
    """O último fecho antes de cada instante (o do minuto que acaba nele)."""
    index = np.searchsorted(minutes.time, times, side="left") - 1
    return minutes.close[np.clip(index, 0, len(minutes) - 1)]


def _open_value(trade: Trade, at: int, price: float) -> float:
    """O que um trade aberto vale num instante: as parciais já feitas e o que ainda
    está aberto ao preço (as comissões e o funding só contam ao fechar)."""
    direction = 1 if trade.side == "long" else -1
    held, cost, realized = trade.quantity, trade.quantity * trade.entry_price, 0.0
    legs = [(add["time"], "add", add) for add in trade.adds or []]
    legs += [(part["time"], "partial", part) for part in trade.partials or []]
    for time, kind, leg in sorted(legs, key=lambda item: item[0]):
        if time > at:
            break
        if kind == "add":
            held += leg["quantity"]
            cost += leg["quantity"] * leg["price"]
        else:
            average = cost / held if held else 0.0
            held -= leg["quantity"]
            cost = average * held
            realized += leg["pnl"]
    average = cost / held if held else 0.0
    return realized + direction * held * (price - average)


def _daily_equity(trades, initial, deposit_times, deposit_amounts, minutes, times) -> np.ndarray:
    """O capital em cada instante de `times`: o inicial, os depósitos, os trades
    fechados e o valor dos abertos."""
    exits = np.array([trade.exit_time for trade in trades], np.int64)
    order = np.argsort(exits, kind="stable")
    closed_pnl = np.concatenate(([0.0], np.cumsum([trades[i].pnl for i in order])))
    closed = closed_pnl[np.searchsorted(exits[order], times, side="right")]
    deposited = np.concatenate(([0.0], np.cumsum(deposit_amounts)))[
        np.searchsorted(deposit_times, times, side="right")
    ]
    equity = initial + deposited + closed
    prices = _closes_at(minutes, times)
    # Cada trade só nos dias em que está aberto (o custo é a soma das durações)
    for trade in trades:
        first = int(np.searchsorted(times, trade.entry_time, side="left"))
        last = int(np.searchsorted(times, trade.exit_time, side="right"))
        for index in range(first, last):
            if times[index] < trade.exit_time:
                equity[index] += _open_value(trade, int(times[index]), float(prices[index]))
    return equity


def _daily_returns(equity: np.ndarray, deposits_per_day: np.ndarray) -> np.ndarray:
    """O retorno de cada dia sem o dinheiro que entrou nele."""
    before = equity[:-1]
    change = equity[1:] - before - deposits_per_day
    with np.errstate(divide="ignore", invalid="ignore"):
        returns = np.where(before > 0, change / before, 0.0)
    return np.nan_to_num(returns)


def _rolling(values: np.ndarray, window: int, fn) -> np.ndarray:
    """`fn` sobre as últimas `window` posições, só a partir de haver `window`."""
    out = np.full(len(values), np.nan)
    for end in range(window, len(values) + 1):
        out[end - 1] = fn(values[end - window : end])
    return out


def _sharpe(returns: np.ndarray) -> float | None:
    if len(returns) < 2:
        return None
    deviation = float(np.std(returns, ddof=1))
    return float(np.mean(returns)) / deviation * math.sqrt(YEAR_DAYS) if deviation > 0 else None


def _sortino(returns: np.ndarray) -> float | None:
    if len(returns) < 2:
        return None
    downside = math.sqrt(float(np.mean(np.minimum(returns, 0.0) ** 2)))
    return float(np.mean(returns)) / downside * math.sqrt(YEAR_DAYS) if downside > 0 else None


def _drawdown(index: np.ndarray, times: np.ndarray) -> tuple[np.ndarray, float, float | None]:
    """A curva (em %, ≤ 0), o máximo e quantos dias durou esse, do pico até voltar a
    ele (ou até ao fim, se não voltou)."""
    peaks = np.maximum.accumulate(index)
    with np.errstate(divide="ignore", invalid="ignore"):
        curve = np.where(peaks > 0, index / peaks - 1, 0.0) * 100
    bottom = int(np.argmin(curve))
    if curve[bottom] >= 0:
        return curve, 0.0, None
    peak = int(np.flatnonzero(index[: bottom + 1] >= peaks[bottom])[-1])
    after = np.flatnonzero(index[bottom:] >= peaks[bottom])
    end = bottom + int(after[0]) if len(after) else len(index) - 1
    return curve, float(curve[bottom]), (int(times[end]) - int(times[peak])) / DAY_MS


def _time_in_market(trades: list[Trade], times: np.ndarray) -> tuple[float, np.ndarray]:
    """A parte do período com pelo menos uma posição aberta e a de cada dia."""
    spans = sorted((trade.entry_time, trade.exit_time) for trade in trades)
    merged: list[list[int]] = []
    for start, end in spans:
        if merged and start <= merged[-1][1]:
            merged[-1][1] = max(merged[-1][1], end)
        else:
            merged.append([start, end])
    daily = np.zeros(len(times) - 1)
    lengths = np.diff(times).astype(float)
    for start, end in merged:
        first = max(int(np.searchsorted(times, start, side="right")) - 1, 0)
        last = min(int(np.searchsorted(times, end, side="left")), len(times) - 1)
        for day in range(first, last):
            overlap = min(end, times[day + 1]) - max(start, times[day])
            if overlap > 0:
                daily[day] += overlap
    total = float(lengths.sum())
    with np.errstate(divide="ignore", invalid="ignore"):
        share = np.where(lengths > 0, daily / lengths, 0.0)
    return (float(daily.sum()) / total * 100 if total > 0 else 0.0), share * 100


def _drawdown_spells(index: np.ndarray, times: np.ndarray) -> list[float]:
    """Quantos dias durou cada queda já recuperada, do pico até voltar a ele."""
    spells: list[float] = []
    peak, peak_at, below = index[0], int(times[0]), False
    for value, at in zip(index[1:], times[1:]):
        if value >= peak:
            if below:
                spells.append((int(at) - peak_at) / DAY_MS)
            peak, peak_at, below = value, int(at), False
        else:
            below = True
    return spells


def _streaks(results: list[bool]) -> tuple[int, int]:
    """A maior sequência de perdas e a de ganhos (`True` = ganhou)."""
    worst = best = run = 0
    last = None
    for won in results:
        run = run + 1 if won == last else 1
        last = won
        if won:
            best = max(best, run)
        else:
            worst = max(worst, run)
    return worst, best


def risk_r(trade: Trade) -> float | None:
    """O resultado em R: o P&L sobre o risco inicial (a quantidade até ao stop)."""
    if trade.stop_pct is None or not trade.raw_entry:
        return None
    risk = trade.quantity * trade.raw_entry * trade.stop_pct / 100
    return trade.pnl / risk if risk > 0 else None


def _current_state(
    index: np.ndarray, times: np.ndarray, curve: np.ndarray, ordered: list[Trade], last_signal: dict | None
) -> dict:
    """O «Estado atual»: onde está o robô na última vela."""
    peaks = np.maximum.accumulate(index)
    last_peak = int(np.flatnonzero(index >= peaks[-1])[-1])
    end = int(times[-1])
    spells = _drawdown_spells(index, times)
    # As que fecharam no fim estavam abertas (o motor fecha-as como `end`)
    still_open = [trade for trade in ordered if trade.exit_reason == "end"]
    closed = [trade.pnl > 0 for trade in ordered if trade.exit_reason != "end"]
    streak = 0
    for won in reversed(closed):
        if won != closed[-1]:
            break
        streak += 1
    worst, best = _streaks(closed)
    # Um máximo novo: o índice acima de todos os de antes
    highs = int(np.sum(index[1:] > np.maximum.accumulate(index)[:-1]))
    days = (end - int(times[0])) / DAY_MS
    return {
        "endAt": end - 60_000,
        "drawdownPct": _number(curve[-1]),
        "peakAt": int(times[last_peak]),
        "daysSinceHigh": _number((end - int(times[last_peak])) / DAY_MS),
        "medianDrawdownDays": _number(np.median(spells)) if spells else None,
        "streak": streak,
        "streakKind": None if not closed else ("win" if closed[-1] else "loss"),
        "worstLossStreak": worst,
        "bestWinStreak": best,
        "open": [
            {"entryRule": trade.entry_rule, "side": trade.side, "r": _number(risk_r(trade)), "pnl": _number(trade.pnl)}
            for trade in sorted(still_open, key=lambda trade: trade.entry_time)
        ],
        "lastSignal": last_signal,
        "newHighs": highs,
        "daysPerHigh": _number(days / highs) if highs else None,
    }


def _weekly_equity(times: np.ndarray, equity: np.ndarray, buy_hold: np.ndarray) -> dict:
    """O gráfico «Equity vs buy & hold»: um ponto por semana (o fecho do 7.º dia desde o
    início) e sempre o último."""
    keep = np.unique(np.concatenate((np.arange(0, len(times), WEEK_DAYS), [len(times) - 1])))
    return {
        "t": [int(times[i]) for i in keep],
        "strategy": [round(float(equity[i]), 2) for i in keep],
        "buyHold": [round(float(buy_hold[i]), 2) for i in keep],
    }


def _buy_hold_value(minutes: Candles, times, first_open, initial, deposit_times, deposit_amounts) -> np.ndarray:
    """O que valeria comprar o ativo com o capital inicial no início e com cada depósito
    no momento em que entrou, e não vender."""
    units = initial / first_open
    held = np.full(len(times), units)
    if len(deposit_times):
        prices = _closes_at(minutes, deposit_times)
        bought = np.concatenate(([0.0], np.cumsum(deposit_amounts / prices)))
        held = held + bought[np.searchsorted(deposit_times, times, side="right")]
    value = held * _closes_at(minutes, times)
    value[0] = initial
    return value


def _series(times: np.ndarray, values: np.ndarray) -> dict:
    """Uma mini-linha: os pontos com valor, no máximo `SERIES_POINTS` (fica sempre o último)."""
    keep = np.flatnonzero(np.isfinite(values))
    if len(keep) > SERIES_POINTS:
        step = math.ceil(len(keep) / SERIES_POINTS)
        keep = np.unique(np.concatenate((keep[::step], keep[-1:])))
    return {"t": [int(times[i]) for i in keep], "v": [round(float(values[i]), 6) for i in keep]}


def _number(value) -> float | None:
    if value is None:
        return None
    value = float(value)
    return value if math.isfinite(value) else None


def overview_block(
    trades: list[Trade],
    summary: dict,
    minutes: Candles,
    strategy: dict,
    start_ms: int,
    last_signal: dict | None = None,
) -> dict:
    """O bloco da coluna `overview`: `cards` (os números), `series` (uma mini-linha por
    cartão), `current` (o «Estado atual», na última vela) e `equity` (o capital e o do
    buy & hold, um ponto por semana)."""
    end_ms = int(minutes.time[-1]) + 60_000
    times = _boundaries(start_ms, end_ms)
    initial = float(summary["initialCapital"])
    deposit_times, deposit_amounts = _deposits(strategy, start_ms, int(minutes.time[-1]))
    deposit_times = np.asarray(deposit_times, np.int64)
    deposit_amounts = np.asarray(deposit_amounts, float)

    equity = _daily_equity(trades, initial, deposit_times, deposit_amounts, minutes, times)
    # O fim é o capital final do motor (as posições fecham todas no fim)
    equity[-1] = float(summary["finalCapital"])
    per_day = np.diff(
        np.concatenate(([0.0], np.cumsum(deposit_amounts)))[np.searchsorted(deposit_times, times, side="right")]
    )
    returns = _daily_returns(equity, per_day)
    index = np.concatenate(([1.0], np.cumprod(1 + returns)))
    days = (end_ms - start_ms) / DAY_MS
    day_times = times[1:]

    total_return = (index[-1] - 1) * 100
    cagr = ((index[-1] ** (YEAR_DAYS / days) - 1) * 100) if index[-1] > 0 and days > 0 else -100.0
    curve, max_drawdown, drawdown_days = _drawdown(index, times)
    volatility = float(np.std(returns, ddof=1)) * math.sqrt(YEAR_DAYS) * 100 if len(returns) > 1 else None

    # Os trades pela ordem em que saíram
    ordered = sorted(trades, key=lambda trade: trade.exit_time)
    exits = np.array([trade.exit_time for trade in ordered], np.int64)
    pnls = np.array([trade.pnl for trade in ordered], float)
    costs = np.array([trade.fees + trade.slippage + trade.funding for trade in ordered], float)
    wins, losses = pnls[pnls > 0], pnls[pnls <= 0]
    payoff = float(wins.mean()) / -float(losses.mean()) if len(wins) and len(losses) and losses.mean() < 0 else None
    in_market, daily_market = _time_in_market(trades, times)

    # As contas acumuladas em cada dia (os trades que já saíram até lá)
    count = np.searchsorted(exits, times, side="right")
    win_sum = np.concatenate(([0.0], np.cumsum(np.where(pnls > 0, pnls, 0.0))))[count]
    loss_sum = np.concatenate(([0.0], np.cumsum(np.where(pnls <= 0, -pnls, 0.0))))[count]
    win_count = np.concatenate(([0], np.cumsum(pnls > 0)))[count]
    with np.errstate(divide="ignore", invalid="ignore"):
        win_rate_line = np.where(count > 0, win_count / count * 100, np.nan)
        profit_factor_line = np.where(loss_sum > 0, win_sum / loss_sum, np.nan)
    costs_line = np.concatenate(([0.0], np.cumsum(costs)))[count]

    first_open = float(minutes.open[min(int(np.searchsorted(minutes.time, start_ms, side="left")), len(minutes) - 1)])
    buy_hold_line = (_closes_at(minutes, times) / first_open - 1) * 100
    buy_hold_line[0] = 0.0

    fees = float(summary.get("totalFees") or 0)
    slippage = float(summary.get("totalSlippage") or 0)
    funding = float(summary.get("totalFunding") or 0)

    cards = {
        "finalCapital": _number(summary["finalCapital"]),
        "initialCapital": initial,
        "deposits": _number(summary.get("totalDeposits") or 0),
        "netProfit": _number(summary["netProfit"]),
        "returnPct": _number(total_return),
        "cagrPct": _number(cagr),
        "buyHoldPct": _number(summary["buyHoldPct"]),
        "sharpe": _number(_sharpe(returns)),
        "sortino": _number(_sortino(returns)),
        "maxDrawdownPct": _number(max_drawdown),
        "calmar": _number(cagr / -max_drawdown) if max_drawdown < 0 else None,
        "drawdownDays": _number(drawdown_days),
        "volatilityPct": _number(volatility),
        "trades": len(trades),
        "tradesPerMonth": _number(len(trades) / (days / MONTH_DAYS)) if days > 0 else None,
        "winRate": _number(summary.get("winRate")),
        "payoff": _number(payoff),
        "profitFactor": _number(summary.get("profitFactor")),
        "expectancy": _number(pnls.mean()) if len(pnls) else None,
        "costs": _number(fees + slippage + funding),
        "fees": fees,
        "slippage": slippage,
        "funding": funding,
        "timeInMarketPct": _number(in_market),
        "maxOpenPositions": int(summary.get("maxOpenPositions") or 0),
        "positiveDaysPct": _number(float(np.mean(returns > 0)) * 100) if len(returns) else None,
        "days": len(returns),
    }
    series = {
        "finalCapital": _series(times, equity),
        "returnPct": _series(times, (index - 1) * 100),
        "buyHoldPct": _series(times, buy_hold_line),
        "sharpe": _series(day_times, _rolling(returns, SHARPE_WINDOW, _sharpe_or_nan)),
        "maxDrawdownPct": _series(times, curve),
        "volatilityPct": _series(
            day_times, _rolling(returns, ROLLING_WINDOW, lambda part: np.std(part, ddof=1) * math.sqrt(YEAR_DAYS) * 100)
        ),
        "trades": _series(times, count.astype(float)),
        "winRate": _series(times, win_rate_line),
        "profitFactor": _series(times, profit_factor_line),
        "costs": _series(times, costs_line),
        "timeInMarketPct": _series(day_times, _rolling(daily_market, ROLLING_WINDOW, np.mean)),
        "positiveDaysPct": _series(day_times, _rolling((returns > 0).astype(float), ROLLING_WINDOW, np.mean) * 100),
    }
    return {
        "cards": cards,
        "series": series,
        "windows": {"sharpe": SHARPE_WINDOW, "rolling": ROLLING_WINDOW},
        "current": _current_state(index, times, curve, ordered, last_signal),
        "equity": _weekly_equity(
            times, equity, _buy_hold_value(minutes, times, first_open, initial, deposit_times, deposit_amounts)
        ),
    }


def _sharpe_or_nan(part: np.ndarray) -> float:
    value = _sharpe(part)
    return np.nan if value is None else value
