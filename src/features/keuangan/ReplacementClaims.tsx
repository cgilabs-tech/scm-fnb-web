export type ReplacementClaim={klaimId:string;poId:string;poNomor:string;poItemId:string;bahanNama:string;satuan:string;sisa:string;status:string};

export function ReplacementClaims({claims}:{claims?:ReplacementClaim[]}) {
  if (!claims?.length) return null;
  return <section className="repeater">
    <h3>Klaim penggantian aktif pada PO</h3>
    <p>Periksa tindak lanjut pemasok. Klaim ini tidak otomatis memotong tagihan atau memblokir pembayaran.</p>
    <ul>{claims.map(c=><li key={`${c.klaimId}:${c.poItemId}`}>{c.poNomor} · {c.bahanNama} · Sisa {c.sisa} {c.satuan} · {c.status.replaceAll('_',' ').toLowerCase()}</li>)}</ul>
  </section>;
}
