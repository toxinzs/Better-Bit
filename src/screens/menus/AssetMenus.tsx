import React from "react";
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useGameStore } from "../../state/gameStore";
import { useNav } from "../../nav/navStore";
import MenuScreen, { MenuRow, SectionLabel } from "../../nav/MenuScreen";
import Card from "../../components/Card";
import Button from "../../components/Button";
import NetWorthChart from "../../components/NetWorthChart";
import { availableCars } from "../../data/assets";
import { homeListingsFor } from "../../engine/location";
import { cityOf } from "../../engine/where";
import { availablePersonalLoans, availableCreditCards } from "../../data/loans";
import { canBuyHome, canFinanceCar, carLoanTerms } from "../../engine/assets";
import { TRANSIT_TEXT, commuteFactor, condLabel, insuranceCost, parkingCost, serviceCost, transitOf } from "../../engine/car";
import { retirementOutlook } from "../../engine/planning";
import { WILL_LABEL, type WillTo } from "../../engine/estate";
import { cushionMonths, fundBalance, fundTarget, worryWord, yearlyCosts } from "../../engine/hardship";
import { ownRunningCost, renovateCheck, spaceLabel } from "../../engine/housing";
import { creditTier, loanStatus, quotedApr } from "../../engine/finance";
import { consolidationCheck, counsellingCheck, inCounselling } from "../../engine/debt";
import { STOCK_DEFS } from "../../data/stocks";
import { totalNetWorth, creditScoreLabel, portfolioValue } from "../../engine/lifeEngine";
import { CountUp } from "../../motion";
import { colors, fonts, fontSize, radii, spacing } from "../../theme";
import { tabStyles } from "../tabs/sharedStyles";
import { ms } from "./menuStyles";

const EXTRA_PAYMENT = 500;
const BUY_AMOUNT = 500;

function creditScoreColor(score: number): string {
  if (score >= 670) return colors.primary;
  if (score >= 580) return colors.gold;
  return colors.danger;
}

// ---------- the hub ----------

export function AssetsHub() {
  const character = useGameStore((s) => s.character);
  const worldState = useGameStore((s) => s.worldState);
  const push = useNav((s) => s.push);
  if (!character) return null;

  const loans = character.loans ?? [];
  const retirement = character.retirement ?? { balance: 0, contributionRate: 0 };
  const debtTotal = loans.reduce((sum, l) => sum + l.balance, 0) + (character.home?.mortgageBalance ?? 0);
  const investTotal = portfolioValue(character, worldState);
  const netWorth = totalNetWorth(character, worldState);
  const score = character.creditScore ?? 650;
  const hist = character.wealthHistory ?? [];
  const change = hist.length >= 2 ? netWorth - hist[hist.length - 2].nw : null;
  const b = character.budget;
  const spent = b ? b.rent + b.living + b.upkeep + (b.other ?? 0) + (b.lifestyle ?? 0) : 0;
  const left = b ? b.income - spent : 0;

  return (
    <ScrollView contentContainerStyle={tabStyles.scroll} showsVerticalScrollIndicator={false}>
      <View style={styles.hero}>
        <Text style={styles.netWorthLabel}>NET WORTH</Text>
        <CountUp value={netWorth} duration={900} style={[styles.netWorthValue, netWorth < 0 && { color: colors.ember }]} />
        {change !== null ? (
          <View style={styles.changeRow}>
            <View style={[styles.dot, { backgroundColor: change >= 0 ? colors.mint : colors.ember }]} />
            <Text style={styles.netWorthChange}>
              {change >= 0 ? "Up" : "Down"} ${Math.abs(change).toLocaleString()} since last year
            </Text>
          </View>
        ) : null}
        <View style={{ marginTop: spacing.lg, alignSelf: "stretch" }}>
          <NetWorthChart points={[...(character.wealthHistory ?? []).slice(-40)]} color={netWorth >= 0 ? colors.primary : colors.ember} />
        </View>
        <View style={styles.leaders}>
          <Leader dot={colors.mint} label="Cash" value={`${character.money < 0 ? "-" : ""}$${Math.abs(character.money).toLocaleString()}`} />
          <Leader dot={colors.sky} label="Invested" value={`$${(investTotal + retirement.balance).toLocaleString()}`} />
          <Leader dot={colors.ember} label="Debt" value={debtTotal > 0 ? `-$${debtTotal.toLocaleString()}` : "$0"} danger={debtTotal > 0} />
        </View>
      </View>

      {b && (b.income > 0 || spent > 0) ? (
        <View style={styles.flowCard}>
          <View style={styles.flowHead}>
            <Text style={styles.flowTitle}>Last year's cash flow</Text>
            <Text style={[styles.flowLeft, { color: left >= 0 ? colors.primary : colors.danger }]}>{left >= 0 ? "+" : "-"}${Math.abs(left).toLocaleString()}</Text>
          </View>
          <View style={styles.flowBar}>
            <View style={[styles.flowSpent, { flex: Math.max(1, Math.min(spent, Math.max(b.income, 1))) }]} />
            <View style={[styles.flowKept, { flex: Math.max(0, b.income - spent) }]} />
          </View>
          <View style={styles.flowRow}>
            <Text style={styles.flowSub}>Earned <Text style={styles.flowNum}>${Math.round(b.income).toLocaleString()}</Text></Text>
            <Text style={styles.flowSub}>Spent <Text style={[styles.flowNum, { color: colors.danger }]}>${Math.round(spent).toLocaleString()}</Text></Text>
            <Text style={styles.flowSub}>Tax <Text style={styles.flowNum}>${Math.round(b.tax).toLocaleString()}</Text></Text>
          </View>
        </View>
      ) : null}

      {character.age >= 18 ? <WorryCard /> : null}

      <SectionLabel>Everyday money</SectionLabel>
      <MenuRow icon="shield-checkmark" color={colors.teal} title="Rainy-day fund" summary={fundBalance(character) > 0 ? `$${fundBalance(character).toLocaleString()} set aside` : "Your cushion against bad luck"} delay={0} onPress={() => push("fund")} />
      <MenuRow icon="wallet" color={colors.primary} title="Budget" summary="Where the money goes" delay={0} onPress={() => push("budget")} />
      <MenuRow icon="receipt" color={colors.danger} title="Taxes" summary="What you pay and what you get back" delay={20} onPress={() => push("taxes")} />
      <MenuRow icon="card" color={colors.danger} title="Credit & Loans" summary={debtTotal > 0 ? `Debt $${debtTotal.toLocaleString()}` : `Credit score ${score}`} delay={40} onPress={() => push("loans")} />
      {(debtTotal > 0 || character.money < 0) && <MenuRow icon="warning" color={colors.danger} title="Bankruptcy" summary="A last resort" delay={50} onPress={() => push("bankrupt")} />}
      <SectionLabel>What you own</SectionLabel>
      <MenuRow icon="home" color={colors.gold} title="Home & Moving" summary={`${cityOf(character).name} · ${character.home ? character.home.name : character.residence?.housing === "rent" ? "Renting" : character.residence?.housing === "own" ? "Homeowner" : "With family"}`} delay={60} onPress={() => push("place")} />
      <MenuRow icon="car-sport" color={colors.smarts} title="Vehicle" summary={character.car ? `${character.car.name} · $${character.car.value.toLocaleString()}` : "No car"} delay={80} onPress={() => push("car")} />
      <MenuRow icon="business" color={colors.gold} title="Property investments" summary={(character.rentals ?? []).length > 0 ? `${character.rentals!.length} rental${character.rentals!.length === 1 ? "" : "s"}` : "Buy to let"} delay={100} onPress={() => push("rentals")} />
      {(character.age >= 18 && (character.money >= 100000 || (character.luxuries ?? []).length > 0)) && (
        <MenuRow icon="diamond" color={colors.looks} title="Luxury & status" summary={(character.luxuries ?? []).length > 0 ? `${character.luxuries!.length} item${character.luxuries!.length === 1 ? "" : "s"}` : "Spend it on something"} delay={110} onPress={() => push("luxury")} />
      )}
      <SectionLabel>Growing it</SectionLabel>
      <MenuRow icon="trending-up" color={colors.primary} title="Investments" summary={investTotal > 0 ? `$${investTotal.toLocaleString()}` : "Nothing invested"} delay={120} onPress={() => push("invest")} />
      <MenuRow icon="umbrella" color={colors.looks} title="Retirement" summary={`$${retirement.balance.toLocaleString()} saved`} delay={140} onPress={() => push("retire")} />
    </ScrollView>
  );
}

function WorryCard() {
  const character = useGameStore((s) => s.character);
  if (!character) return null;
  const w = Math.round(character.worry ?? 0);
  const col = w >= 65 ? colors.ember : w >= 40 ? colors.primary : colors.mint;
  const months = cushionMonths(character);
  return (
    <View style={styles.flowCard}>
      <View style={styles.flowHead}>
        <Text style={styles.flowTitle}>Money worries</Text>
        <Text style={[styles.flowLeft, { color: col }]}>{worryWord(w)}</Text>
      </View>
      <View style={styles.flowBar}>
        <View style={{ flex: Math.max(1, w), backgroundColor: col }} />
        <View style={{ flex: Math.max(0, 100 - w), backgroundColor: colors.surfaceRaised }} />
      </View>
      <Text style={styles.flowSub}>{`Cushion: about ${months < 0.1 ? "no time" : months < 1 ? "under a month" : `${months.toFixed(months < 10 ? 1 : 0)} months`} of bills`}</Text>
      {(character.worryWhy ?? []).slice(0, 3).map((t, i) => (
        <Text key={i} style={[styles.flowSub, { marginTop: 2 }]}>{`\u2022 ${t}`}</Text>
      ))}
    </View>
  );
}

// A dotted-leader row: label ........ value, with a small meaning dot.
function Leader({ label, value, dot, danger }: { label: string; value: string; dot: string; danger?: boolean }) {
  return (
    <View style={styles.leader}>
      <View style={[styles.dot, { backgroundColor: dot }]} />
      <Text style={styles.leaderLabel}>{label}</Text>
      <View style={styles.leaderDots} />
      <Text style={[styles.leaderValue, danger && { color: colors.ember }]}>{value}</Text>
    </View>
  );
}

// ---------- rainy-day fund ----------

export function FundMenu() {
  const character = useGameStore((s) => s.character);
  const deposit = useGameStore((s) => s.fundDeposit);
  const withdraw = useGameStore((s) => s.fundWithdraw);
  const auto = useGameStore((s) => s.fundAuto);
  if (!character) return null;
  const c = character;
  const bal = fundBalance(c);
  const target = fundTarget(c);
  const pct = Math.min(100, Math.round((bal / Math.max(1, target)) * 100));
  const amounts = [100, 500, 1000, 5000].filter((a) => a <= Math.max(c.money, 0) || a === 100);
  return (
    <MenuScreen title="Rainy-day fund" icon="shield-checkmark" color={colors.teal}>
      <Card>
        <View style={ms.statRow}>
          <Text style={ms.statLabel}>Set aside</Text>
          <Text style={[ms.statValue, { color: colors.teal }]}>{`$${bal.toLocaleString()}`}</Text>
        </View>
        <View style={styles.flowBar}>
          <View style={{ flex: Math.max(1, pct), backgroundColor: colors.teal }} />
          <View style={{ flex: Math.max(0, 100 - pct), backgroundColor: colors.surfaceRaised }} />
        </View>
        <Text style={tabStyles.logLine}>{`A good fund holds six months of bills: about $${target.toLocaleString()} for you (your costs run to about $${yearlyCosts(c).toLocaleString()} a year).`}</Text>
        <Text style={tabStyles.logLine}>It earns a little more than your cash, counts toward your net worth, and steps in automatically if you're about to miss a payment or rent. Surprise bills hurt much less when it's there.</Text>
      </Card>
      <Card>
        <Text style={ms.subheading}>Put money in</Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
          {amounts.map((a) => (
            <Button key={a} label={`$${a.toLocaleString()}`} variant="secondary" disabled={c.money < a} onPress={() => deposit(a)} />
          ))}
          <Button label="All spare cash" variant="secondary" disabled={c.money < 200} onPress={() => deposit(Math.floor(c.money * 0.8))} />
        </View>
        {bal > 0 ? (
          <View style={{ marginTop: spacing.md }}>
            <Text style={ms.subheading}>Take money out</Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
              <Button label="$500" variant="secondary" disabled={bal < 500} onPress={() => withdraw(500)} />
              <Button label="Half" variant="secondary" onPress={() => withdraw(Math.floor(bal / 2))} />
              <Button label="Everything" variant="danger" onPress={() => withdraw(bal)} />
            </View>
          </View>
        ) : null}
      </Card>
      <Card>
        <Text style={ms.subheading}>Save automatically</Text>
        <Text style={tabStyles.logLine}>{`Each year a share of your take-home goes in on its own, until the fund is double its target. Right now: ${c.fund?.auto ?? 0}%.`}</Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, marginTop: spacing.sm }}>
          {[0, 5, 10, 15, 20].map((p) => (
            <Button key={p} label={p === 0 ? "Off" : `${p}%`} variant={(c.fund?.auto ?? 0) === p ? "primary" : "secondary"} onPress={() => auto(p)} />
          ))}
        </View>
      </Card>
    </MenuScreen>
  );
}

// ---------- car ----------

const usd = (n: number) => `$${Math.round(n).toLocaleString()}`;

export function CarMenu() {
  const character = useGameStore((s) => s.character);
  const buyCar = useGameStore((s) => s.buyCar);
  const sellCar = useGameStore((s) => s.sellCar);
  const serviceCarAct = useGameStore((s) => s.serviceCar);
  if (!character) return null;
  const c = character;
  const cars = availableCars(c.age);
  const car = c.car;
  const loan = (c.loans ?? []).find((l) => l.collateral === "car");
  const transit = transitOf(c);
  const cond = car?.cond ?? 70;
  const condColor = cond >= 60 ? colors.primary : cond >= 40 ? colors.gold : colors.danger;
  const canService = !!car && car.serviced !== c.age && c.money >= serviceCost(c);
  return (
    <MenuScreen title="Vehicle" icon="car-sport" color={colors.smarts}>
      <Card>
        <Text style={ms.subheading}>{c.job || c.age >= 18 ? "Getting around" : "Wheels"}</Text>
        <Text style={tabStyles.logLine}>{`${cityOf(c).name}: ${TRANSIT_TEXT[transit]}`}</Text>
        {!car && c.job && commuteFactor(c) < 1 ? (
          <Text style={[tabStyles.logLine, { color: colors.danger }]}>{`Without a car you lose about ${Math.round((1 - commuteFactor(c)) * 100)}% of your pay to missed shifts.`}</Text>
        ) : null}
      </Card>
      <Card>
        {car ? (
          <View>
            <View style={ms.ownedRow}>
              <Text style={ms.ownedName}>{car.name}</Text>
              <Text style={ms.ownedValue}>{usd(car.value)}</Text>
            </View>
            <Text style={[tabStyles.logLine, { color: condColor }]}>{`Condition: ${condLabel(cond)} (${Math.round(cond)}%)`}</Text>
            <Text style={tabStyles.logLine}>{`Running costs: ${usd(insuranceCost(c) + parkingCost(c))} a year (insurance${parkingCost(c) ? " and parking" : ""}). Loses about 12% of its value every year.`}</Text>
            {(car.surchargeUntil ?? 0) > c.age ? <Text style={[tabStyles.logLine, { color: colors.gold }]}>{`Premiums are up after a claim until age ${car.surchargeUntil}.`}</Text> : null}
            {cond < 40 ? <Text style={[tabStyles.logLine, { color: colors.danger }]}>It's wearing out. A breakdown is likely. Service it, or expect a bill.</Text> : null}
            {loan ? <Text style={[tabStyles.logLine, { color: colors.gold }]}>{`Loan: ${usd(loan.balance)} left, ${usd(loan.minPayment)} a year at ${(loan.apr * 100).toFixed(1)}%. Miss two payments and it's repossessed.`}</Text> : null}
            <View style={{ gap: spacing.sm, marginTop: spacing.sm }}>
              <Button label={car.serviced === c.age ? "Serviced this year" : `Service it (${usd(serviceCost(c))})`} icon="construct" variant="secondary" disabled={!canService} onPress={serviceCarAct} />
              <Button label={`Sell car (${usd(car.value * 0.85)}${loan ? ", after the loan" : ""})`} icon="cash" variant="danger" onPress={sellCar} />
            </View>
          </View>
        ) : cars.length === 0 ? (
          <Text style={tabStyles.logLine}>Too young to buy a car yet.</Text>
        ) : (
          cars.map((listing) => {
            const fin = canFinanceCar(c, listing);
            const t = carLoanTerms(c, listing);
            const cash = c.money >= listing.price;
            return (
              <View key={listing.name} style={{ marginBottom: spacing.md }}>
                <View style={ms.ownedRow}>
                  <Text style={ms.listingName}>{listing.name}</Text>
                  <Text style={ms.listingPrice}>{usd(listing.price)}</Text>
                </View>
                <View style={{ flexDirection: "row", gap: spacing.sm, marginTop: spacing.xs }}>
                  <View style={{ flex: 1 }}><Button label="Buy outright" icon="cash" variant="secondary" disabled={!cash} onPress={() => buyCar(listing, false)} /></View>
                  <View style={{ flex: 1 }}><Button label={`Finance (${usd(t.down)} down)`} icon="card" variant="secondary" disabled={!fin.ok} onPress={() => buyCar(listing, true)} /></View>
                </View>
                <Text style={ms.listingSub}>{fin.ok ? `${usd(t.payment)}/yr for 5 years at ${(t.apr * 100).toFixed(1)}%` : cash ? "Financing: " + (fin.reason ?? "") : fin.reason ?? ""}</Text>
              </View>
            );
          })
        )}
      </Card>
    </MenuScreen>
  );
}

// ---------- home ----------

export function HomeMenu() {
  const character = useGameStore((s) => s.character);
  const buyHome = useGameStore((s) => s.buyHome);
  const sellHome = useGameStore((s) => s.sellHome);
  const renovateAct = useGameStore((s) => s.renovate);
  if (!character) return null;
  const c = character;
  const homes = c.age >= 18 ? homeListingsFor(c) : [];
  const reno = renovateCheck(c);
  const space = spaceLabel(c);
  const rentNow = c.residence?.housing === "rent" ? c.residence.rent ?? 0 : 0;
  return (
    <MenuScreen title="Home" icon="home" color={colors.gold}>
      {space ? (
        <Card>
          <Text style={[tabStyles.logLine, { color: space.tone === "tight" ? colors.danger : space.tone === "roomy" ? colors.primary : colors.textPrimary }]}>{`Space: ${space.text}.`}</Text>
        </Card>
      ) : null}
      <Card>
        {c.home ? (
          <View>
            <View style={ms.ownedRow}>
              <Text style={ms.ownedName}>{c.home.name}</Text>
              <Text style={ms.ownedValue}>{usd(c.home.value)}</Text>
            </View>
            {c.home.mortgageBalance > 0 ? (
              <Text style={tabStyles.logLine}>
                Mortgage remaining: {usd(c.home.mortgageBalance)} ({usd(c.home.yearlyPayment)}/yr{c.home.apr ? ` at ${(c.home.apr * 100).toFixed(1)}%` : ""})
              </Text>
            ) : (
              <Text style={tabStyles.logLine}>Paid off - you own this outright.</Text>
            )}
            <Text style={tabStyles.logLine}>{`Running costs: about ${usd(ownRunningCost(c.home.value))} a year (property tax, upkeep, insurance). Leaks and storms come out of your pocket, but nobody can raise your rent or evict you.`}</Text>
            {c.home.damage ? <Text style={[tabStyles.logLine, { color: colors.danger }]}>A bodged repair is still hanging over you.</Text> : null}
            <View style={{ gap: spacing.sm, marginTop: spacing.sm }}>
              <Button label={reno.ok ? `Renovate (${usd(reno.cost)}, +10% value)` : reno.reason ?? "Renovate"} icon="hammer" variant="secondary" disabled={!reno.ok} onPress={renovateAct} />
              <Button label="Sell home" icon="cash" variant="danger" onPress={sellHome} />
            </View>
          </View>
        ) : homes.length === 0 ? (
          <Text style={tabStyles.logLine}>Too young to buy a home yet.</Text>
        ) : (
          <View>
            <Text style={[tabStyles.logLine, { marginBottom: spacing.sm }]}>
              {rentNow > 0 ? `You pay ${usd(rentNow)} a year in rent and own nothing. Owning costs a deposit and running costs, but your home gains value, your rent can't be hiked, and the mortgage interest is partly relieved.` : "Owning costs a deposit and running costs, but your home gains value, nobody can raise your rent or evict you, and the mortgage interest is partly relieved."}
            </Text>
            {homes.map((listing) => {
              const chk = canBuyHome(c, listing);
              return (
                <TouchableOpacity
                  key={listing.name}
                  accessibilityRole="button"
                  activeOpacity={0.7}
                  style={[ms.listingRow, !chk.ok && ms.listingDisabled]}
                  onPress={() => chk.ok && buyHome(listing)}
                >
                  <View style={{ flex: 1, paddingRight: spacing.sm }}>
                    <Text style={ms.listingName}>{listing.name}</Text>
                    <Text style={ms.listingSub}>{chk.ok ? `${usd(chk.down)} down · ${(chk.apr * 100).toFixed(1)}% mortgage · ${usd(chk.payment)}/yr · ~${usd(ownRunningCost(listing.price))}/yr to run` : chk.reason}</Text>
                  </View>
                  <Text style={ms.listingPrice}>{usd(listing.price)}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        )}
      </Card>
    </MenuScreen>
  );
}

// ---------- credit & loans ----------

export function LoansMenu() {
  const character = useGameStore((s) => s.character);
  const takeOutLoan = useGameStore((s) => s.takeOutLoan);
  const openCreditCard = useGameStore((s) => s.openCreditCard);
  const payDownLoan = useGameStore((s) => s.payDownLoan);
  const chargeCard = useGameStore((s) => s.chargeCard);
  const consolidateDebts = useGameStore((s) => s.consolidateDebts);
  const startCounselling = useGameStore((s) => s.startCounselling);
  if (!character) return null;
  const c = character;
  const score = c.creditScore ?? 650;
  const loans = c.loans ?? [];
  const hasCard = loans.some((l) => l.kind === "creditCard");
  const loanListings = availablePersonalLoans(c.age, score);
  const cardListings = availableCreditCards(c.age, score);
  const tier = creditTier(score);
  const note = c.creditNote && c.age - c.creditNote.age <= 1 ? c.creditNote : null;
  const locked = inCounselling(c);
  const cons = consolidationCheck(c);
  const couns = counsellingCheck(c);
  const toneColor = (t: "ok" | "late" | "bad") => (t === "bad" ? colors.danger : t === "late" ? colors.gold : colors.primary);
  return (
    <MenuScreen title="Credit & Loans" icon="card" color={colors.danger}>
      <Card>
        <View style={ms.statRow}>
          <Text style={ms.statLabel}>Credit Score</Text>
          <View style={{ flexDirection: "row", alignItems: "baseline", gap: 6 }}>
            <Text style={[ms.statValue, { color: creditScoreColor(score) }]}>{score}</Text>
            <Text style={{ color: creditScoreColor(score), fontFamily: fonts.semiBold, fontSize: fontSize.sm }}>{creditScoreLabel(score)}</Text>
          </View>
        </View>
        <Text style={tabStyles.logLine}>{tier.blurb}</Text>
        {note && note.why.length > 0 && (
          <View style={{ marginTop: spacing.sm }}>
            <Text style={ms.subheading}>{`Last year ${note.delta >= 0 ? "+" : ""}${note.delta}`}</Text>
            {note.why.map((w, i) => (
              <Text key={i} style={tabStyles.logLine}>{`\u2022 ${w}`}</Text>
            ))}
          </View>
        )}
        {c.garnish && <Text style={[tabStyles.logLine, { color: colors.danger, marginTop: spacing.sm }]}>{`${Math.round(c.garnish.pct * 100)}% of your pay is being garnished for a defaulted debt. Pay it off to stop it.`}</Text>}
        {locked && <Text style={[tabStyles.logLine, { color: colors.gold, marginTop: spacing.sm }]}>{`You're on a counselling plan until age ${c.counselling!.until}. No new credit until then.`}</Text>}
        {c.home && (c.home.missed ?? 0) > 0 && <Text style={[tabStyles.logLine, { color: colors.danger, marginTop: spacing.sm }]}>The bank is watching your mortgage. Miss another year and they foreclose.</Text>}
      </Card>

      {loans.length > 0 && (
        <Card>
          <Text style={ms.subheading}>What you owe</Text>
          {loans.map((loan) => {
            const st = loanStatus(loan);
            return (
              <View key={loan.id} style={ms.rowBlock}>
                <View style={ms.rowHead}>
                  <Text style={ms.ownedName}>{loan.name}</Text>
                  <Text style={ms.ownedValue}>${loan.balance.toLocaleString()}</Text>
                </View>
                <Text style={tabStyles.logLine}>
                  {loan.kind === "creditCard"
                    ? `${(loan.apr * 100).toFixed(0)}% APR \u00b7 $${(loan.limit ?? 0).toLocaleString()} limit`
                    : `${(loan.apr * 100).toFixed(0)}% APR \u00b7 $${loan.minPayment.toLocaleString()}/yr`}
                  {"  "}
                  <Text style={{ color: toneColor(st.tone), fontFamily: fonts.semiBold }}>{st.label}</Text>
                </Text>
                <View style={ms.btnRow}>
                  {loan.kind === "creditCard" && !loan.defaulted && (
                    <Button label={`Charge $${EXTRA_PAYMENT}`} icon="card" size="sm" variant="secondary" disabled={(loan.limit ?? 0) - loan.balance < EXTRA_PAYMENT} onPress={() => chargeCard(loan.id, EXTRA_PAYMENT)} />
                  )}
                  <Button label={`Pay extra $${EXTRA_PAYMENT}`} icon="cash" size="sm" variant="secondary" disabled={c.money < EXTRA_PAYMENT || loan.balance <= 0} onPress={() => payDownLoan(loan.id, EXTRA_PAYMENT)} />
                  <Button label={`Pay it off ($${loan.balance.toLocaleString()})`} icon="checkmark-circle" size="sm" disabled={c.money < loan.balance || loan.balance <= 0} onPress={() => payDownLoan(loan.id, loan.balance)} />
                </View>
              </View>
            );
          })}
        </Card>
      )}

      {(cons.ok || couns.ok || loans.length > 1) && (
        <Card>
          <Text style={ms.subheading}>Getting out of it</Text>
          <Text style={tabStyles.logLine}>{cons.ok ? `Roll your ${loans.filter((l) => l.kind !== "student").length} debts into one 5-year loan at ${((cons.apr ?? 0) * 100).toFixed(0)}% (a ${(cons.fee ?? 0).toLocaleString()} dollar fee).` : cons.reason}</Text>
          <View style={ms.btnRow}>
            <Button label="Consolidate" icon="git-merge" size="sm" disabled={!cons.ok} onPress={consolidateDebts} />
          </View>
          <Text style={[tabStyles.logLine, { marginTop: spacing.sm }]}>{couns.ok ? "A counsellor can cut your rates and waive penalties, but you can't borrow for three years." : couns.reason}</Text>
          <View style={ms.btnRow}>
            <Button label="Credit counselling ($300)" icon="heart" size="sm" variant="secondary" disabled={!couns.ok || c.money < 300} onPress={startCounselling} />
          </View>
        </Card>
      )}

      <Card>
        {!hasCard &&
          (cardListings.length === 0 ? (
            <Text style={tabStyles.logLine}>No credit cards available yet.</Text>
          ) : (
            cardListings.map((listing) => (
              <TouchableOpacity key={listing.name} accessibilityRole="button" activeOpacity={0.7} disabled={locked} style={[ms.listingRow, locked && ms.listingDisabled]} onPress={() => openCreditCard(listing)}>
                <View>
                  <Text style={ms.listingName}>{listing.name}</Text>
                  <Text style={ms.listingSub}>{(quotedApr(listing.apr, score) * 100).toFixed(0)}% APR for you</Text>
                </View>
                <Text style={ms.listingPrice}>${listing.limit.toLocaleString()} limit</Text>
              </TouchableOpacity>
            ))
          ))}

        {loanListings.length > 0 && (
          <View style={{ marginTop: 2 }}>
            <Text style={ms.subheading}>Personal loans</Text>
            {loanListings.map((listing) => {
              const payday = listing.name === "Payday Advance";
              const apr = payday ? listing.apr : quotedApr(listing.apr, score);
              return (
                <TouchableOpacity key={listing.name} accessibilityRole="button" activeOpacity={0.7} disabled={locked} style={[ms.listingRow, locked && ms.listingDisabled]} onPress={() => takeOutLoan(listing)}>
                  <View style={{ flex: 1, paddingRight: spacing.sm }}>
                    <Text style={ms.listingName}>{listing.name}</Text>
                    <Text style={[ms.listingSub, payday && { color: colors.danger }]}>{(apr * 100).toFixed(0)}% APR · {listing.termYears}yr{payday ? " · a debt trap if you slip" : ""}</Text>
                  </View>
                  <Text style={ms.listingPrice}>${listing.amount.toLocaleString()}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        )}
      </Card>
    </MenuScreen>
  );
}

// ---------- investments ----------

export function InvestMenu() {
  const character = useGameStore((s) => s.character);
  const worldState = useGameStore((s) => s.worldState);
  const buyStock = useGameStore((s) => s.buyStock);
  const sellStock = useGameStore((s) => s.sellStock);
  if (!character) return null;
  const stocks = worldState.stocks ?? [];
  const portfolio = character.portfolio ?? [];
  return (
    <MenuScreen title="Investments" icon="trending-up" color={colors.primary}>
      <Card>
        {character.age < 18 ? (
          <Text style={tabStyles.logLine}>Too young to open a brokerage account yet.</Text>
        ) : (
          <>
            {portfolio.length > 0 && (
              <View style={{ marginBottom: spacing.sm }}>
                <Text style={ms.subheading}>Your holdings</Text>
                {portfolio.map((holding) => {
                  const stock = stocks.find((s) => s.ticker === holding.ticker);
                  const def = STOCK_DEFS.find((d) => d.ticker === holding.ticker);
                  const price = stock?.price ?? 0;
                  const value = Math.round(price * holding.shares);
                  const gain = value - holding.costBasis;
                  return (
                    <View key={holding.ticker} style={ms.rowBlock}>
                      <View style={ms.rowHead}>
                        <Text style={ms.ownedName}>{holding.ticker} · {holding.shares} sh</Text>
                        <Text style={ms.ownedValue}>${value.toLocaleString()}</Text>
                      </View>
                      <Text style={tabStyles.logLine}>
                        {def?.name ?? holding.ticker} · ${price.toFixed(2)}/sh ·{" "}
                        <Text style={{ color: gain >= 0 ? colors.primary : colors.danger }}>
                          {gain >= 0 ? "+" : "-"}${Math.abs(Math.round(gain)).toLocaleString()}
                        </Text>
                      </Text>
                      <View style={ms.btnRow}>
                        <Button label="Sell all" icon="cash" size="sm" variant="secondary" onPress={() => sellStock(holding.ticker, holding.shares)} />
                      </View>
                    </View>
                  );
                })}
              </View>
            )}
            <Text style={ms.subheading}>Market</Text>
            {stocks.map((stock) => {
              const def = STOCK_DEFS.find((d) => d.ticker === stock.ticker);
              const changePct = stock.prevPrice > 0 ? ((stock.price - stock.prevPrice) / stock.prevPrice) * 100 : 0;
              const shares = Math.floor(BUY_AMOUNT / stock.price);
              return (
                <View key={stock.ticker} style={ms.rowBlock}>
                  <View style={ms.rowHead}>
                    <Text style={ms.ownedName}>{stock.ticker} · {def?.name ?? stock.ticker}</Text>
                    <Text style={ms.ownedValue}>${stock.price.toFixed(2)}</Text>
                  </View>
                  <Text style={tabStyles.logLine}>
                    {def?.sector ?? ""} ·{" "}
                    <Text style={{ color: changePct >= 0 ? colors.primary : colors.danger }}>
                      {changePct >= 0 ? "+" : ""}{changePct.toFixed(1)}% this year
                    </Text>
                  </Text>
                  <View style={ms.btnRow}>
                    <Button label={`Buy $${BUY_AMOUNT} (${shares} sh)`} icon="trending-up" size="sm" variant="secondary" disabled={shares < 1 || character.money < shares * stock.price} onPress={() => buyStock(stock.ticker, shares)} />
                  </View>
                </View>
              );
            })}
          </>
        )}
      </Card>
    </MenuScreen>
  );
}

// ---------- retirement ----------

export function RetireMenu() {
  const character = useGameStore((s) => s.character);
  const setRate = useGameStore((s) => s.setContributionRate);
  const withdraw = useGameStore((s) => s.withdrawRetirement);
  const worldState = useGameStore((s) => s.worldState);
  const setWill = useGameStore((s) => s.setWill);
  if (!character) return null;
  const retirement = character.retirement ?? { balance: 0, contributionRate: 0 };
  const pct = Math.round(retirement.contributionRate * 100);
  const out = retirementOutlook(character, worldState);
  const outCol = out.status === "Comfortable" || out.status === "On track" ? colors.primary : out.status === "Behind" ? colors.gold : colors.danger;
  return (
    <MenuScreen title="Retirement" icon="umbrella" color={colors.looks}>
      {character.age >= 18 ? (
        <Card>
          <View style={ms.statRow}>
            <Text style={ms.statLabel}>Your outlook</Text>
            <Text style={[ms.statValue, { color: outCol }]}>{out.status}</Text>
          </View>
          <Text style={tabStyles.logLine}>{character.retired ? `You're retired. You live on your pension and savings; your savings are drawn down automatically when cash runs short.` : `At your current pace you'd have about $${out.projected.toLocaleString()} saved by ${out.atAge}, plus a pension of about $${out.pension.toLocaleString()} a year. Your lifestyle would need about $${out.need.toLocaleString()} a year, so that covers roughly ${out.yearsCovered >= 60 ? "all of" : out.yearsCovered + " years of"} the gap.`}</Text>
          <Text style={tabStyles.logLine}>{out.status === "Far behind" || out.status === "Behind" ? "Put more away now: the employer match is free money and every year compounds." : "You're in decent shape. Keep it up."}</Text>
        </Card>
      ) : null}
      <Card>
        <View style={ms.statRow}>
          <Text style={ms.statLabel}>Balance</Text>
          <Text style={[ms.statValue, { color: colors.primary }]}>${retirement.balance.toLocaleString()}</Text>
        </View>
        <View style={[ms.statRow, { borderBottomWidth: 0, marginBottom: spacing.sm }]}>
          <Text style={ms.statLabel}>Contribution</Text>
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel="Decrease" activeOpacity={0.7} style={ms.stepper} onPress={() => setRate(Math.max(0, pct - 1))}>
              <Ionicons name="remove" size={16} color={colors.textPrimary} />
            </TouchableOpacity>
            <Text style={{ color: colors.textPrimary, fontFamily: fonts.semiBold, fontSize: fontSize.lg, minWidth: 42, textAlign: "center" }}>{pct}%</Text>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel="Increase" activeOpacity={0.7} style={ms.stepper} onPress={() => setRate(Math.min(50, pct + 1))}>
              <Ionicons name="add" size={16} color={colors.textPrimary} />
            </TouchableOpacity>
          </View>
        </View>
        <Text style={tabStyles.logLine}>
          Pre-tax, comes off your paycheck automatically. Your employer matches 50% of the first 6%{character.job ? "" : " - start a job to actually contribute"}.
        </Text>
        <View style={ms.btnRow}>
          <Button label="Withdraw $1,000" icon="cash" size="sm" variant="secondary" disabled={retirement.balance < 1000} onPress={() => withdraw(1000)} />
        </View>
        {character.age < 60 && <Text style={ms.subheading}>10% early-withdrawal penalty before age 60</Text>}
      </Card>
      {character.age >= 25 ? (
        <Card>
          <Text style={ms.subheading}>Your will</Text>
          <Text style={tabStyles.logLine}>{`When you die, what you leave is split between the people you name${character.will ? `. Right now: ${WILL_LABEL[character.will.to].toLowerCase()}` : " (nothing set: it goes to family)"}. Estates above about $1 million are taxed at 30%. Money left to charity counts toward your giving.`}</Text>
          <View style={{ gap: spacing.sm, marginTop: spacing.sm }}>
            {(Object.keys(WILL_LABEL) as WillTo[]).map((k) => (
              <Button key={k} label={WILL_LABEL[k]} variant={(character.will?.to ?? "family") === k ? "primary" : "secondary"} onPress={() => setWill(k)} />
            ))}
          </View>
        </Card>
      ) : null}
    </MenuScreen>
  );
}

const styles = StyleSheet.create({
  hero: { paddingTop: spacing.md, paddingBottom: spacing.lg, marginBottom: spacing.md, alignItems: "center" },
  dot: { width: 6, height: 6, borderRadius: 3 },
  changeRow: { flexDirection: "row", alignItems: "center", gap: 7, marginTop: 4 },
  leaders: { alignSelf: "stretch", marginTop: spacing.lg, gap: 2 },
  leader: { flexDirection: "row", alignItems: "center", gap: 9, paddingVertical: 7 },
  leaderLabel: { color: colors.textSecondary, fontFamily: fonts.regular, fontSize: fontSize.base },
  leaderDots: { flex: 1, height: 1, borderBottomWidth: 1, borderStyle: "dotted", borderColor: colors.hairline, marginTop: 6 },
  leaderValue: { color: colors.textPrimary, fontFamily: fonts.light, fontSize: fontSize.lg },
  netWorthLabel: { color: colors.textMuted, fontFamily: fonts.semiBold, fontSize: fontSize.xs, letterSpacing: 3, marginBottom: 2 },
  netWorthValue: { color: colors.textPrimary, fontFamily: fonts.thin, fontSize: 64, letterSpacing: -2 },
  netWorthChange: { color: colors.textSecondary, fontFamily: fonts.regular, fontSize: fontSize.md },
  flowCard: { borderRadius: radii.lg, borderWidth: 1, borderColor: colors.hairline, padding: spacing.lg, marginTop: spacing.sm },
  flowHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", marginBottom: spacing.sm },
  flowTitle: { color: colors.textMuted, fontFamily: fonts.semiBold, fontSize: fontSize.xs, letterSpacing: 2, textTransform: "uppercase" },
  flowLeft: { fontFamily: fonts.light, fontSize: fontSize.xl },
  flowBar: { flexDirection: "row", height: 3, borderRadius: 2, overflow: "hidden", backgroundColor: colors.track, gap: 2 },
  flowSpent: { backgroundColor: colors.ember, borderRadius: 2 },
  flowKept: { backgroundColor: colors.mint, borderRadius: 2 },
  flowRow: { flexDirection: "row", justifyContent: "space-between", marginTop: spacing.sm },
  flowSub: { color: colors.textMuted, fontFamily: fonts.semiBold, fontSize: fontSize.sm },
  flowNum: { color: colors.textPrimary, fontFamily: fonts.semiBold },
});
