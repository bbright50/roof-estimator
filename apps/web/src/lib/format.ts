const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const usdRange = (lo: number, hi: number) => `${usd.format(lo)} – ${usd.format(hi)}`;

export const fmt = {
  money: (n: number) => usd.format(n),
  range: (lo: number, hi: number) => usdRange(lo, hi),
  sqft: (n: number) => `${Math.round(n).toLocaleString()} sqft`,
  squares: (n: number) => `${(n / 100).toFixed(1)}`,
  pitch: (degrees: number) => {
    const slope = Math.tan((degrees * Math.PI) / 180) * 12;
    return `${slope.toFixed(0)}/12`;
  },
};
