import type {
  MenuCalculationNutritionComparison,
  MenuNutritionFulfillmentValue,
  MenuNutritionIngredient,
  MenuNutritionProfile,
  MenuNutritionTargetValue,
  MenuNutritionValue,
} from '../lib/contract';

const primaryNutrients = [
  ['energiKkal', 'Energi', 'kkal'],
  ['proteinG', 'Protein', 'g'],
  ['lemakG', 'Lemak', 'g'],
  ['karbohidratG', 'Karbohidrat', 'g'],
  ['seratG', 'Serat', 'g'],
] as const;

export function decimalValue(value: string): string {
  const [whole, fraction = ''] = value.split('.');
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const usefulFraction = fraction.replace(/0+$/, '');
  return `${grouped}${usefulFraction ? `,${usefulFraction}` : ''}`;
}

function nutrientValue(value: MenuNutritionValue | undefined): string {
  return !value?.complete || value.value == null ? '-' : decimalValue(value.value);
}

function targetValue(value: MenuNutritionTargetValue | undefined): string {
  if (!value?.complete) return '-';
  if (value.min !== null && value.max !== null) return value.min === value.max ? decimalValue(value.min) : `${decimalValue(value.min)}–${decimalValue(value.max)}`;
  if (value.min !== null) return `≥ ${decimalValue(value.min)}`;
  if (value.max !== null) return `≤ ${decimalValue(value.max)}`;
  return '-';
}

function fulfillmentValue(value: MenuNutritionFulfillmentValue | undefined): string {
  if (!value?.complete) return '-';
  if (value.terhadapMinimumPersen !== null && value.terhadapMaksimumPersen !== null) {
    const lower = decimalValue(value.terhadapMaksimumPersen);
    const upper = decimalValue(value.terhadapMinimumPersen);
    return lower === upper ? `${lower}%` : `${lower}–${upper}%`;
  }
  const percent = value.terhadapMinimumPersen ?? value.terhadapMaksimumPersen;
  return percent === null ? '-' : `${decimalValue(percent)}%`;
}

function foodGroupLabel(value: string): string {
  const labels: Record<string, string> = {
    KARBOHIDRAT: 'Sumber Karbohidrat',
    PROTEIN_HEWANI: 'Protein Hewani',
    PROTEIN_NABATI: 'Protein Nabati',
    SAYUR: 'Sayur',
    BUAH: 'Buah',
    SUSU: 'Susu',
    LEMAK: 'Minyak/Lemak',
    GULA: 'Gula',
    LAINNYA: 'Lainnya',
  };
  return labels[value] ?? value.replaceAll('_', ' ').toLowerCase().replace(/^./, (letter) => letter.toUpperCase());
}

type SheetProfile = Pick<MenuNutritionProfile, 'profilPorsiId' | 'kode' | 'nama' | 'kandunganGizi'>;

function ingredientPortion(ingredient: MenuNutritionIngredient, profile: SheetProfile) {
  return ingredient.porsi.find((portion) => (
    profile.profilPorsiId && portion.profilPorsiId === profile.profilPorsiId
  ) || portion.kode === profile.kode);
}

function comparisonForProfile(comparisons: MenuCalculationNutritionComparison[] | undefined, profile: SheetProfile) {
  return comparisons?.find((comparison) => (
    profile.profilPorsiId && comparison.profilPorsiId === profile.profilPorsiId
  ) || comparison.kode === profile.kode);
}

export function MenuNutritionSheet({
  title,
  profiles,
  ingredients,
  comparisons,
  label = 'Nilai gizi menu per bahan dan porsi',
}: {
  title: string;
  profiles: SheetProfile[];
  ingredients: MenuNutritionIngredient[];
  comparisons?: MenuCalculationNutritionComparison[];
  label?: string;
}) {
  const orderedProfiles = [...profiles].sort((left, right) => {
    const order = (code: string) => code === 'KECIL' ? 0 : code === 'BESAR' ? 1 : 2;
    return order(left.kode) - order(right.kode) || left.nama.localeCompare(right.nama);
  });
  const summarySpan = 2 + (orderedProfiles.length * 2);
  return <section className="nutrition-sheet" aria-label={label}>
    <h3>{title}</h3>
    <div className="nutrition-sheet-scroll" tabIndex={0} role="region" aria-label={`${label}, dapat digulir mendatar`}>
      <table className="nutrition-sheet-table" aria-label={label}>
        <thead>
          <tr>
            <th rowSpan={2}>Sumber Pangan</th>
            <th rowSpan={2}>Nama Bahan Makanan</th>
            {orderedProfiles.map((profile) => <th rowSpan={2} key={`weight-${profile.profilPorsiId ?? profile.kode}`}>Berat {profile.nama} (g)</th>)}
            {orderedProfiles.map((profile) => <th rowSpan={2} key={`exchange-${profile.profilPorsiId ?? profile.kode}`}>Satuan Penukar {profile.nama}</th>)}
            {orderedProfiles.map((profile, index) => <th className={`nutrition-profile-heading profile-${index + 1}`} colSpan={primaryNutrients.length} key={`nutrition-${profile.profilPorsiId ?? profile.kode}`}>Nilai Gizi {profile.nama}</th>)}
          </tr>
          <tr>{orderedProfiles.flatMap((profile, index) => primaryNutrients.map(([key, name, unit]) => <th className={`profile-${index + 1}`} key={`${profile.profilPorsiId ?? profile.kode}-${key}`}>{name} ({unit})</th>))}</tr>
        </thead>
        <tbody>
          {ingredients.map((ingredient, index) => {
            const showGroup = index === 0 || ingredients[index - 1]?.kelompokPangan !== ingredient.kelompokPangan;
            return <tr key={`${ingredient.urutan}-${ingredient.bahanId}`}>
              <th scope="row">{showGroup ? foodGroupLabel(ingredient.kelompokPangan) : ''}</th>
              <td>{ingredient.bahanNama}</td>
              {orderedProfiles.map((profile) => { const portion = ingredientPortion(ingredient, profile); return <td key={`weight-${profile.profilPorsiId ?? profile.kode}`}>{portion?.gramBersih ? decimalValue(portion.gramBersih) : '-'}</td>; })}
              {orderedProfiles.map((profile) => { const portion = ingredientPortion(ingredient, profile); return <td key={`exchange-${profile.profilPorsiId ?? profile.kode}`}>{portion?.satuanPenukar || '-'}</td>; })}
              {orderedProfiles.flatMap((profile) => { const portion = ingredientPortion(ingredient, profile); return primaryNutrients.map(([key]) => <td className={!portion?.kandunganGizi[key]?.complete ? 'incomplete' : undefined} key={`${profile.profilPorsiId ?? profile.kode}-${key}`}>{nutrientValue(portion?.kandunganGizi[key])}</td>); })}
            </tr>;
          })}
        </tbody>
        <tfoot>
          <tr><th aria-hidden="true" /><th colSpan={summarySpan - 1}>Total Zat Gizi</th>{orderedProfiles.flatMap((profile) => primaryNutrients.map(([key]) => { const comparison = comparisonForProfile(comparisons, profile); return <td key={`${profile.profilPorsiId ?? profile.kode}-${key}`}>{nutrientValue(comparison?.kandunganGizi[key] ?? profile.kandunganGizi[key])}</td>; }))}</tr>
          <tr><th aria-hidden="true" /><th colSpan={summarySpan - 1}>Kebutuhan zat gizi</th>{orderedProfiles.flatMap((profile) => primaryNutrients.map(([key]) => <td key={`${profile.profilPorsiId ?? profile.kode}-${key}`}>{targetValue(comparisonForProfile(comparisons, profile)?.kebutuhanGizi[key])}</td>))}</tr>
          <tr className="nutrition-fulfillment-row"><th aria-hidden="true" /><th colSpan={summarySpan - 1}>% Pemenuhan zat gizi</th>{orderedProfiles.flatMap((profile) => primaryNutrients.map(([key]) => <td key={`${profile.profilPorsiId ?? profile.kode}-${key}`}>{fulfillmentValue(comparisonForProfile(comparisons, profile)?.pemenuhanGizi[key])}</td>))}</tr>
        </tfoot>
      </table>
    </div>
  </section>;
}
