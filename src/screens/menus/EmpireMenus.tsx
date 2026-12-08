import React from "react";
import { StyleSheet, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useGameStore } from "../../state/gameStore";
import { useNav } from "../../nav/navStore";
import MenuScreen, { MenuRow, SectionLabel } from "../../nav/MenuScreen";
import Card from "../../components/Card";
import Button from "../../components/Button";
import Chip from "../../components/Chip";
import { BUSINESSES, bizDef } from "../../data/businesses";
import { LUXURIES } from "../../data/luxury";
import { capacity } from "../../engine/business";
import {
  MAX_HOLDINGS, MGR_TIERS, MgrTier, buyBackCost, buyCost, canAcquire, companyCount, empireProfit, empireUnlocked, freshCost, holdingExpandCost,
  holdingHireCost, holdingMarketingCost, holdingOutlook, holdings, ipoCheck, managerOf, marketCap, mgrFee, rawValue,
} from "../../engine/empire";
import { canBuy, luxuries, luxuryValue, statusLabel, statusOf, statusParts } from "../../engine/luxury";
import { valueOfBiz } from "../../engine/business";
import { colors, fonts, fontSize, spacing } from "../../theme";
import { ms } from "./menuStyles";

const money = (n: number) => `${n < 0 ? "-" : ""}$${Math.abs(Math.round(n)).toLocaleString()}`;
const short = (n: number) => {
  const a = Math.abs(n);
  const s = a >= 1e9 ? `${(a / 1e9).toFixed(1)}B` : a >= 1e6 ? `${(a / 1e6).toFixed(1)}M` : a >= 1e3 ? `${Math.round(a / 1e3)}k` : `${Math.round(a)}`;
  return `${n < 0 ? "-" : ""}$${s}`;
};

function Line({ label, value, good, bad, bold }: { label: string; value: string; good?: boolean; bad?: boolean; bold?: boolean }) {
  return (
    <View style={styles.line}>
      <Text style={[styles.lineLabel, bold && { fontFamily: fonts.bold }]}>{label}</Text>
      <Text style={[styles.lineValue, good && { color: colors.primary }, bad && { color: colors.danger }, bold && { fontFamily: fonts.bold }]}>{value}</Text>
    </View>
  );
}

function Bar({ value, color }: { value: number; color: string }) {
  return (
    <View style={styles.track}>
      <View style={[styles.fill, { width: `${Math.max(3, Math.min(100, value))}%`, backgroundColor: color }]} />
    </View>
  );
}

// ---------------------------------------------------------------- the empire

export function EmpireMenu() {
  const character = useGameStore((s) => s.character);
  const world = useGameStore((s) => s.worldState);
  const push = useNav((s) => s.push);
  const goPublic = useGameStore((x) => x.goPublic);
  const takePrivate = useGameStore((x) => x.takePrivate);
  if (!character) return null;
  const c = character;
  if (!empireUnlocked(c)) {
    return (
      <MenuScreen title="Your empire" icon="business" color={colors.gold}>
        <Card>
          <Text style={styles.title}>Not yet</Text>
          <Text style={ms.note}>Build your first business up to level 3 (or have $300,000 on hand) and a second company becomes possible.</Text>
        </Card>
      </MenuScreen>
    );
  }
  const hs = holdings(c);
  const ipo = c.empire?.ipo;
  const check = ipoCheck(c);
  const profit = empireProfit(c);
  return (
    <MenuScreen title="Your empire" icon="business" color={colors.gold}>
      <Card>
        <Text style={styles.title}>{companyCount(c)} {companyCount(c) === 1 ? "company" : "companies"}</Text>
        <Text style={styles.sub}>{ipo ? `Listed since ${ipo.since} · you own ${Math.round((1 - ipo.pct) * 100)}%` : "Privately held"}</Text>
        <View style={{ marginTop: spacing.sm }}>
          <Line label="Worth, all together" value={money(ipo ? marketCap(c) : rawValue(c))} bold />
          <Line label="Profit last year" value={money(profit)} good={profit >= 0} bad={profit < 0} />
          <Line label="Status" value={`${statusOf(c)} · ${statusLabel(statusOf(c))}`} />
        </View>
      </Card>

      <SectionLabel>Companies</SectionLabel>
      {c.business ? (
        <MenuRow icon="storefront" color={colors.gold} title={c.business.name} summary={`Flagship · level ${c.business.level} · ${c.business.lastProfit >= 0 ? "+" : "-"}${short(c.business.lastProfit)} last year`} delay={0} onPress={() => push("business")} />
      ) : null}
      {hs.map((h, i) => {
        const def = bizDef(h.type);
        const mgr = managerOf(c, h);
        return (
          <MenuRow
            key={h.id}
            icon={(def?.icon ?? "briefcase") as keyof typeof Ionicons.glyphMap}
            color={mgr ? colors.primary : colors.gold}
            title={h.name}
            summary={`${def?.label ?? "Company"} · L${h.level} · ${h.lastProfit >= 0 ? "+" : "-"}${short(h.lastProfit)} · ${mgr ? `run by ${mgr.name.split(" ")[0]}` : "no manager"}`}
            delay={20 + i * 15}
            onPress={() => push("holding", { id: h.id })}
          />
        );
      })}
      {hs.length < MAX_HOLDINGS ? (
        <MenuRow icon="add-circle" color={colors.primary} title="Add a company" summary={`Start one or buy one · ${hs.length}/${MAX_HOLDINGS} slots used`} delay={90} onPress={() => push("acquire")} />
      ) : null}

      <SectionLabel>Going public</SectionLabel>
      <Card>
        {ipo ? (
          <>
            <Text style={ms.note}>The public owns {Math.round(ipo.pct * 100)}% of the group. Shares are at {ipo.index.toFixed(2)}x their listing price, and outside owners take their share of the dividends.</Text>
            <Line label="Raised at listing" value={money(ipo.raised)} />
            <Line label="Market value" value={money(marketCap(c))} />
            <Button label={`Take it private (${money(buyBackCost(c))})`} icon="lock-closed" size="sm" variant="secondary" disabled={c.money < buyBackCost(c)} onPress={takePrivate} style={{ marginTop: spacing.sm }} />
          </>
        ) : (
          <>
            <Text style={ms.note}>List the group on the stock market, sell a slice of it for a pile of cash, and answer to shareholders ever after.</Text>
            {check.ok ? (
              <View style={ms.btnRow}>
                {[0.15, 0.25, 0.4].map((p) => (
                  <Button key={p} label={`Sell ${Math.round(p * 100)}% for ${short(rawValue(c) * 1.25 * p * 0.95)}`} icon="trending-up" size="sm" onPress={() => goPublic(p)} />
                ))}
              </View>
            ) : (
              <Text style={[ms.note, { color: colors.gold }]}>{check.reason}</Text>
            )}
          </>
        )}
      </Card>

      <SectionLabel>Spending it</SectionLabel>
      <MenuRow icon="diamond" color={colors.looks} title="Luxury & status" summary={`${luxuries(c).length} item${luxuries(c).length === 1 ? "" : "s"} · status ${statusOf(c)}`} delay={120} onPress={() => push("luxury")} />
    </MenuScreen>
  );
}

// ---------------------------------------------------------------- one holding

export function HoldingMenu({ id }: { id: string }) {
  const character = useGameStore((s) => s.character);
  const world = useGameStore((s) => s.worldState);
  const push = useNav((s) => s.push);
  const pop = useNav((s) => s.pop);
  const act = useGameStore((x) => x.holdingAct);
  const hireMgr = useGameStore((x) => x.hireMgr);
  const dismissMgr = useGameStore((x) => x.dismissMgr);
  const sellCompany = useGameStore((x) => x.sellCompany);
  if (!character) return null;
  const c = character;
  const h = holdings(c).find((x) => x.id === id);
  if (!h) {
    return (
      <MenuScreen title="Company" icon="storefront" color={colors.gold}>
        <Text style={ms.note}>That company isn't yours any more.</Text>
      </MenuScreen>
    );
  }
  const def = bizDef(h.type);
  const mgr = managerOf(c, h);
  const o = holdingOutlook(c, world, h);
  const cap = capacity(h);
  return (
    <MenuScreen title={h.name} icon={(def?.icon ?? "storefront") as keyof typeof Ionicons.glyphMap} color={colors.gold}>
      <Card>
        <Text style={styles.title}>{h.name}</Text>
        <Text style={styles.sub}>{def?.label} · level {h.level}/5 · {h.employees}/{cap} staff · yours since {h.acquired}</Text>
        <View style={[styles.rowBetween, { marginTop: spacing.sm }]}>
          <Text style={styles.lineLabel}>Reputation</Text>
          <Text style={styles.lineValue}>{Math.round(h.rep)}</Text>
        </View>
        <Bar value={h.rep} color={colors.love} />
        {h.badYears >= 1 && <Text style={[ms.note, { color: colors.danger, marginTop: spacing.xs }]}>{h.badYears} losing year{h.badYears === 1 ? "" : "s"} in a row. Three and it may go under.</Text>}
      </Card>

      <Card>
        <Text style={ms.subheading}>Last year</Text>
        <Line label="Revenue" value={money(h.lastRevenue)} />
        <Line label="Profit" value={money(h.lastProfit)} good={h.lastProfit >= 0} bad={h.lastProfit < 0} bold />
        <Line label="Lifetime profit" value={money(h.totalProfit)} />
        <Text style={ms.subheading}>This year, on average</Text>
        <Line label="Expected revenue" value={money(o.revenue)} />
        <Line label="Wages" value={`-${money(o.wages)}`} />
        {mgr ? <Line label="Manager's pay" value={`-${money(o.salary)}`} /> : null}
        <Line label="Expected profit" value={money(o.profit)} good={o.profit >= 0} bad={o.profit < 0} bold />
      </Card>

      <Card>
        <Text style={ms.subheading}>Who runs it</Text>
        {mgr ? (
          <>
            <View style={styles.rowBetween}>
              <Text style={styles.title}>{mgr.name}</Text>
              <Chip label={`Skill ${Math.round(h.skill ?? 50)}`} color={colors.smarts} />
            </View>
            <Text style={ms.note}>General manager since {h.mgrSince ?? h.acquired}. Paid {money(h.salary ?? 0)} a year. Loyalty {Math.round(mgr.level)}/100: if it drops, expect a raise demand, or worse.</Text>
            <Bar value={mgr.level} color={mgr.level < 38 ? colors.danger : mgr.level < 60 ? colors.gold : colors.primary} />
            <View style={ms.btnRow}>
              <Button label="Open their page" icon="person" size="sm" variant="secondary" onPress={() => push("person", { id: mgr.id })} />
              <Button label="Let them go" icon="person-remove" size="sm" variant="ghost" onPress={() => dismissMgr(h.id)} />
            </View>
          </>
        ) : (
          <>
            <Text style={ms.note}>Nobody competent is running it, so it makes about {Math.round(0.62 * 100)}% of what it could, and it wears on you. A manager costs a salary but also keeps the revenue up and the stress down.</Text>
            {(Object.keys(MGR_TIERS) as MgrTier[]).map((t) => (
              <View key={t} style={styles.tierRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.tierTitle}>{MGR_TIERS[t].label} manager</Text>
                  <Text style={ms.note}>{MGR_TIERS[t].blurb} Fee {money(mgrFee(c, t))}.</Text>
                </View>
                <Button label="Hire" size="sm" disabled={c.money < mgrFee(c, t)} onPress={() => hireMgr(h.id, t)} />
              </View>
            ))}
          </>
        )}
      </Card>

      <Card>
        <Text style={ms.subheading}>Run it</Text>
        <View style={ms.btnRow}>
          <Button label={`Hire (${money(holdingHireCost(c))})`} icon="person-add" size="sm" disabled={h.employees >= cap || c.money < holdingHireCost(c)} onPress={() => act(h.id, "hire")} />
          <Button label="Let someone go" icon="person-remove" size="sm" variant="ghost" disabled={h.employees <= 0} onPress={() => act(h.id, "fire")} />
        </View>
        <View style={ms.btnRow}>
          <Button label={`Marketing (${money(holdingMarketingCost(c, world, h))})`} icon="megaphone" size="sm" disabled={h.marketAge === c.age || c.money < holdingMarketingCost(c, world, h)} onPress={() => act(h.id, "market")} />
          <Button label={h.level >= 5 ? "Fully expanded" : `Expand (${money(holdingExpandCost(c, h))})`} icon="resize" size="sm" disabled={h.level >= 5 || c.money < holdingExpandCost(c, h)} onPress={() => act(h.id, "expand")} />
        </View>
      </Card>

      <Card>
        <Text style={ms.subheading}>Exit</Text>
        <Text style={ms.note}>A buyer would pay about {money(Math.round(valueOfBiz(c, h) * 0.95))}.</Text>
        <View style={ms.btnRow}>
          <Button label="Sell it" icon="cash" size="sm" variant="secondary" onPress={() => { sellCompany(h.id); pop(); }} />
        </View>
      </Card>
    </MenuScreen>
  );
}

// ---------------------------------------------------------------- adding one

export function AcquireMenu({ bizKey }: { bizKey?: string }) {
  const character = useGameStore((s) => s.character);
  const push = useNav((s) => s.push);
  const pop = useNav((s) => s.pop);
  const addCompany = useGameStore((x) => x.addCompany);
  const [name, setName] = React.useState("");
  if (!character) return null;
  const c = character;
  const def = bizDef(bizKey);
  if (!def) {
    return (
      <MenuScreen title="Add a company" icon="add-circle" color={colors.gold}>
        <Text style={ms.note}>Start from scratch or buy one that's already trading. Each company you own beyond the first can have its own manager.</Text>
        {BUSINESSES.map((d, i) => {
          const chk = canAcquire(c, d, "fresh");
          return (
            <MenuRow key={d.key} icon={d.icon as keyof typeof Ionicons.glyphMap} color={colors.gold} title={d.label} summary={`${money(freshCost(c, d))} to start · ${money(buyCost(c, d))} to buy one`} disabled={c.age < d.minAge || (!chk.ok && /limit/.test(chk.reason ?? ""))} delay={i * 20} onPress={() => push("acquire", { key: d.key })} />
          );
        })}
      </MenuScreen>
    );
  }
  const fresh = canAcquire(c, def, "fresh");
  const buy = canAcquire(c, def, "buy");
  return (
    <MenuScreen title={def.label} icon={def.icon as keyof typeof Ionicons.glyphMap} color={colors.gold}>
      <Card>
        <Text style={styles.title}>{def.label}</Text>
        <Text style={ms.note}>{def.blurb}</Text>
        <Text style={ms.subheading}>Name it</Text>
        <TextInput value={name} onChangeText={setName} placeholder={`${c.lastName} ${def.label}`} placeholderTextColor={colors.textMuted} style={styles.input} maxLength={30} />
      </Card>
      <Card>
        <Text style={ms.subheading}>Start from scratch</Text>
        <Text style={ms.note}>Level 1, a small team, a reputation to earn. {money(fresh.cost)}.</Text>
        {!fresh.ok && <Text style={[ms.note, { color: colors.danger }]}>{fresh.reason}</Text>}
        <Button label={`Open for ${money(fresh.cost)}`} icon="storefront" disabled={!fresh.ok} onPress={() => { addCompany(def.key, name, "fresh"); pop(); pop(); }} style={{ marginTop: spacing.sm }} />
      </Card>
      <Card>
        <Text style={ms.subheading}>Buy one that's trading</Text>
        <Text style={ms.note}>Level 2 on day one, with staff and regulars. Pricey: {money(buy.cost)}.</Text>
        {!buy.ok && <Text style={[ms.note, { color: colors.danger }]}>{buy.reason}</Text>}
        <Button label={`Buy for ${money(buy.cost)}`} icon="cash" variant="primary" disabled={!buy.ok} onPress={() => { addCompany(def.key, name, "buy"); pop(); pop(); }} style={{ marginTop: spacing.sm }} />
      </Card>
    </MenuScreen>
  );
}

// ---------------------------------------------------------------- luxury & status

export function LuxuryMenu() {
  const character = useGameStore((s) => s.character);
  const buyLux = useGameStore((x) => x.buyLux);
  const sellLux = useGameStore((x) => x.sellLux);
  if (!character) return null;
  const c = character;
  const parts = statusParts(c);
  const owned = luxuries(c);
  return (
    <MenuScreen title="Luxury & status" icon="diamond" color={colors.looks}>
      <Card>
        <Text style={styles.title}>Status {parts.total}</Text>
        <Text style={styles.sub}>{statusLabel(parts.total)}</Text>
        <Bar value={parts.total} color={colors.looks} />
        <View style={{ marginTop: spacing.sm }}>
          <Line label="From what you own" value={`+${parts.items}`} />
          <Line label="From your wealth" value={`+${parts.wealth}`} />
          <Line label="From your giving" value={`+${parts.giving}`} />
        </View>
        <Text style={ms.note}>The more people know who you are, the more invitations arrive. Everything you own costs money every year to keep, and some of it only goes down in value.</Text>
      </Card>

      {owned.length > 0 && (
        <>
          <SectionLabel>{`What you have · ${money(luxuryValue(c))}`}</SectionLabel>
          {owned.map((l) => {
            const d = LUXURIES.find((x) => x.key === l.key)!;
            const up = l.value - l.paid;
            return (
              <Card key={l.key}>
                <View style={styles.rowBetween}>
                  <Text style={styles.tierTitle}>{d.label}</Text>
                  <Text style={styles.lineValue}>{money(l.value)}</Text>
                </View>
                <Text style={ms.note}>Bought at {l.bought} for {money(l.paid)} ({up >= 0 ? "+" : "-"}{money(Math.abs(up))}). Upkeep {money(d.upkeep)} a year.</Text>
                <View style={ms.btnRow}>
                  <Button label={`Sell for ${money(Math.round(l.value * 0.85))}`} size="sm" variant="ghost" icon="cash" onPress={() => sellLux(l.key)} />
                </View>
              </Card>
            );
          })}
        </>
      )}

      <SectionLabel>For sale</SectionLabel>
      {LUXURIES.filter((d) => !owned.some((l) => l.key === d.key)).map((d, i) => {
        const chk = canBuy(c, d.key);
        return (
          <MenuRow
            key={d.key}
            icon={d.icon as keyof typeof Ionicons.glyphMap}
            color={colors.looks}
            title={d.label}
            summary={`${short(d.price)} · +${d.status} status · ${short(d.upkeep)}/yr`}
            right={<Button label="Buy" size="sm" disabled={!chk.ok} onPress={() => buyLux(d.key)} />}
            delay={i * 15}
            onPress={() => chk.ok && buyLux(d.key)}
          />
        );
      })}
    </MenuScreen>
  );
}

const styles = StyleSheet.create({
  title: { color: colors.textPrimary, fontFamily: fonts.bold, fontSize: fontSize.lg },
  sub: { color: colors.textMuted, fontFamily: fonts.semiBold, fontSize: fontSize.sm, marginTop: 2 },
  track: { height: 7, borderRadius: 4, backgroundColor: colors.surfaceRaised, overflow: "hidden", marginTop: 4 },
  fill: { height: 7, borderRadius: 4 },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  line: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 3 },
  lineLabel: { color: colors.textSecondary, fontFamily: fonts.regular, fontSize: fontSize.md, flex: 1 },
  lineValue: { color: colors.textPrimary, fontFamily: fonts.semiBold, fontSize: fontSize.md },
  tierRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm, marginTop: spacing.sm },
  tierTitle: { color: colors.textPrimary, fontFamily: fonts.semiBold, fontSize: fontSize.base },
  input: { backgroundColor: colors.surfaceRaised, color: colors.textPrimary, borderRadius: 12, padding: spacing.md, fontFamily: fonts.regular, fontSize: fontSize.base, marginTop: spacing.xs },
});
