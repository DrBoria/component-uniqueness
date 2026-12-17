export const PromoPanel = () => (
  <section
    className="p-[14px] bg-[#fafafa] rounded-[5px]"
    onMouseEnter={open}
  >
    <h2 className="text-[19px] text-[#0d0d0d] tracking-[0.6px]">
      Monthly offer
    </h2>
    <div className="flex gap-[10px] shadow-[0_1px_2px_#00000018]">
      <Badge tone="muted" count={2} />
      <span className="cursor-pointer opacity-95">Starts now</span>
    </div>
    <button
      type="button"
      aria-pressed={active}
      onClick={toggle}
      className="cursor-pointer"
    >
      Save
    </button>
  </section>
);
