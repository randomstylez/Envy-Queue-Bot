import { ButtonStyle } from "discord.js";

import { Store } from "../../db/store.ts";
import { EveryoneButton } from "../../types/button.types.ts";
import type { ButtonInteraction } from "../../types/interaction.types.ts";
import { ButtonUtils } from "../../utils/button.utils.ts";
import { CallNextUtils } from "../../utils/call-next.utils.ts";

export class CallNextButton extends EveryoneButton {
    static readonly ID = "call-next";

    customId = CallNextButton.ID;
    label = "Call Next";
    style = ButtonStyle.Primary;

    async handle(inter: ButtonInteraction) {
        const { queue } = await ButtonUtils.getButtonContext(inter);

        const store = new Store(inter.store.guild);
        const channel = inter.channel;

        const response = await CallNextUtils.callNext(
            store,
            queue,
            inter.member.id,
            async (content, userId) => {
                return channel.send({
                    content,
                    allowedMentions: {
                        parse: [],
                        users: [userId],
                    },
                });
            }
        );

        await inter.respond(response, false);
    }
}