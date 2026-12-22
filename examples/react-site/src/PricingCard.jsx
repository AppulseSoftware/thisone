export function PricingCard({ plan, price, contents, onBuy }) {
  return (
    <section className="card">
      <h2>{plan}</h2>
      <p className="price">{price}</p>
      <p className="contents">{contents}</p>
      <BuyButton plan={plan} onClick={onBuy} />
    </section>
  );
}

function BuyButton({ plan, onClick }) {
  return (
    <button type="button" className="buy" onClick={onClick}>
      Buy {plan}
    </button>
  );
}
