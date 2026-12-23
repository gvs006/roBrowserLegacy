export function instalarLoja(rede, habilitada) {
	if (habilitada !== true) return;

	// A estrutura original conserva o id usado pelo hook do CashShopEngine.
	function ListaCash(fp, fim) {
		this.count = fp.readUShort();
		this.tabNum = fp.readUShort();
		this.items = [];
		if (fim - fp.tell() !== this.count * 14) {
			this.count = 0;
			return;
		}
		for (let i = 0; i < this.count; i++) {
			this.items.push({
				itemId: fp.readULong(),
				price: fp.readULong(),
				location: fp.readULong(),
				viewSprite: fp.readUShort()
			});
		}
	}
	ListaCash.size = -1;
	rede.registerPacket(0x08ca, ListaCash);
}
