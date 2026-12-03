# 炸板 / 开板回封明细 · 字段说明

覆盖：2026-02-24 → 2026-12-02，183 个交易日。
本表只收**收盘没封住、或封住但中途开过板**的记录：9259 条（回封 3240 / 炸板 6019）。
全市场同时段触及涨停记录共 20318 条，其余 11059 条为全天未开板的硬板（见另一件全量包）。

## 明细列（zhaban_open_detail_2026.csv）

| 列 | 含义 |
|---|---|
| date | 交易日 |
| code / name | 股票代码（6 位）/ 名称 |
| board | MAIN 主板 / CHINEXT 创业板 / STAR 科创板 |
| limit_price | 当日涨停价 |
| sealed | 1=收盘仍封住（回封成功） 0=炸板 |
| is_zhaban | 1=触及涨停但收盘未封住 |
| first_touch_time | 当日第一次触及涨停价的时刻（分钟线，HH:MM） |
| last_seal_time | 当日最后一次处于涨停价的时刻 |
| minutes_at_limit | 收盘封住的连续分钟数 |
| open_count | 盘中离开涨停价后又回来的次数 |
| touch_bars | 当日触及涨停价的分钟数合计 |
| seal_ratio | 封板强度 = 收盘封住分钟数 / 当日总交易分钟数 |
| next_open_gap / next_high_pct / next_close_pct | 次日开盘/最高/收盘相对当日收盘的涨跌幅（%） |
| next_is_limit | 次日是否涨停 |

## 日汇总列（zhaban_open_daily_2026.csv）

| 列 | 含义 |
|---|---|
| touch_n | 当日开过板的记录数 |
| resealed_n / broken_n | 其中回封 / 炸板数 |
| broken_rate_pct | 炸板率（broken_n / touch_n，%） |
| avg_open_count / max_open_count | 平均 / 最多开板次数 |
| avg_seal_ratio | 平均封板强度 |

## 口径与边界

1. 涨停按未复权价判：close_raw >= round(preclose_raw*(1+limit_pct),2) - 0.001；主板 10%、创业板/科创板 20%，ST 2026-07-06 前 5%、之后 10%。
2. 时间点来自 1 分钟线，精度到分钟；无逐笔委托 ⇒ **没有封单金额/封单笔数**，不硬编。
3. 次日字段相对当日收盘；最后一个交易日无次日（留空，不是 0）。
4. 只做数据，不构成任何投资建议，不承诺收益。
