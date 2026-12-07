import { ButtonStyle } from "discord.js";

import { AdminButton } from "../../types/button.types.ts";
import type { ButtonInteraction } from "../../types/interaction.types.ts";
import { ButtonUtils } from "../../utils/button.utils.ts";
import { CallNextUtils } from "../../utils/call-next.utils.ts";

export class CancelCallButton extends AdminButton {
	static readonly ID = "cancel-call";

	customId = CancelCallButton.ID;
	label = "Cancel Call";
	style = ButtonStyle.Danger;

	async handle(inter: ButtonInteraction) {
		const { queue } = await ButtonUtils.getButtonContext(inter);

		const response = await CallNextUtils.cancelActiveCall(
			inter.store.guild.id,
			queue.id,
			inter.member.id
		);

		await inter.respond(response, false);
	}
}