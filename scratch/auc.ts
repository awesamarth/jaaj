const i = await Bun.file("data/site/index.json").json();
for (const c of i.countries) {
  const sub = (f: (x: any) => boolean) => c.cases.filter(f);
  const auc = (xs: any[]) => { const pos = xs.filter(x => x.truth === "petitioner"), neg = xs.filter(x => x.truth === "respondent"); let s = 0; for (const a of pos) for (const b of neg) s += a.pFinal > b.pFinal ? 1 : a.pFinal === b.pFinal ? .5 : 0; return s / (pos.length * neg.length); };
  const aucP = (xs: any[]) => { const pos = xs.filter(x => x.truth === "petitioner"), neg = xs.filter(x => x.truth === "respondent"); let s = 0; for (const a of pos) for (const b of neg) s += a.pPrior > b.pPrior ? 1 : a.pPrior === b.pPrior ? .5 : 0; return s / (pos.length * neg.length); };
  console.log(c.country, "AUC final", auc(c.cases).toFixed(3), "AUC prior", aucP(c.cases).toFixed(3), c.country === "us" ? "clean AUC " + auc(sub((x: any) => x.term >= 2024)).toFixed(3) + " clean prior " + aucP(sub((x: any) => x.term >= 2024)).toFixed(3) : "");
}
