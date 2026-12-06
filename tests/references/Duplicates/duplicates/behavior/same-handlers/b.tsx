export const DismissPanel = () => (
	<form onSubmit={submit} style={{ display: "flex", gap: "8px" }}>
		<input value={value} onChange={change} />
		<button type="button" onClick={close}>
			Dismiss
		</button>
	</form>
);
