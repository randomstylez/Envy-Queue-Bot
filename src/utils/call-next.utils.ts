import type { Snowflake } from "discord.js";

import type { DbQueue } from "../db/schema.ts";
import type { Store } from "../db/store.ts";
import { MemberRemovalReason } from "../types/db.types.ts";
import { MemberUtils } from "./member.utils.ts";
import { DisplayUtils } from "./display.utils.ts";

interface ActiveCall {
    store: Store;
    memberId: bigint;
    userId: Snowflake;
    joinTime: bigint;
    expiresAt: number;
    timer?: ReturnType<typeof setTimeout>;
}

export namespace CallNextUtils {
    const CALL_TIMEOUT_MS = 5 * 60 * 1000;

    const activeCalls = new Map<string, ActiveCall>();

    function getKey(guildId: Snowflake, queueId: bigint) {
        return `${guildId}:${queueId}`;
    }

    export function getActiveCall(
        guildId: Snowflake,
        queueId: bigint
    ) {
        return activeCalls.get(getKey(guildId, queueId));
    }

    export function cancelCall(
        guildId: Snowflake,
        queueId: bigint,
        memberId?: bigint
    ) {
        const key = getKey(guildId, queueId);
        const call = activeCalls.get(key);

        if (!call) return;

        if (memberId !== undefined && call.memberId !== memberId) {
            return;
        }

        if (call.timer) {
            clearTimeout(call.timer);
        }

        activeCalls.delete(key);

        setImmediate(() => {
            DisplayUtils.requestDisplayUpdate({
                store: call.store,
                queueId,
            });
        });
    }

    export async function callNext(
        store: Store,
        queue: DbQueue,
        sendNotification: (
            content: string,
            userId: Snowflake
        ) => Promise<unknown>
    ): Promise<string> {
        const key = getKey(store.guild.id, queue.id);

        const existingCall = activeCalls.get(key);

        if (existingCall) {
            return `A player has already been called. Deadline: <t:${Math.floor(existingCall.expiresAt / 1000)}:R>.`;
        }

        const nextMember = store.dbMembers()
            .filter(member => member.queueId === queue.id)
            .first();

        if (!nextMember) {
            return "The queue is empty.";
        }

        const call: ActiveCall = {
            store,
            memberId: nextMember.id,
            userId: nextMember.userId,
            joinTime: nextMember.joinTime,
            expiresAt: Date.now() + CALL_TIMEOUT_MS,
        };

        activeCalls.set(key, call);

        try {
            await sendNotification(
                `<@${call.userId}> A spot is available in the **${queue.name}** queue!\n\n` +
                `Please join the party and leave the queue within **5 minutes**, or you will automatically be removed.\n\n` +
                `Response deadline: <t:${Math.floor(call.expiresAt / 1000)}:R>`,
                call.userId
            );
        }
        catch (error) {
            if (activeCalls.get(key) === call) {
                cancelCall(store.guild.id, queue.id);
            }

            console.error("Failed to notify next player:", error);
            return "Failed to notify the next player.";
        }

        if (activeCalls.get(key) !== call) {
            return "The player is no longer being called.";
        }

        call.timer = setTimeout(async () => {
            try {
                if (activeCalls.get(key) !== call) return;

                const currentQueue = store.dbQueues().get(queue.id);
                const currentMember = store.dbMembers().get(call.memberId);

                if (
                    !currentQueue ||
                    !currentMember ||
                    currentMember.queueId !== queue.id ||
                    currentMember.userId !== call.userId ||
                    currentMember.joinTime !== call.joinTime
                ) {
                    return;
                }

                const deletedMembers = await MemberUtils.deleteMembers({
                    store,
                    queues: [currentQueue],
                    reason: MemberRemovalReason.Kicked,
                    by: {
                        userId: call.userId,
                    },
                    force: true,
                });

                if (deletedMembers.length > 0) {
                    await sendNotification(
                        `<@${call.userId}> was automatically removed from the **${currentQueue.name}** queue for failing to respond within 5 minutes.\n\n` +
                        `The next player can now be called.`,
                        call.userId
                    );
                }
            }
            catch (error) {
                console.error("Call Next timeout failed:", error);
            }
            finally {
                if (activeCalls.get(key) === call) {
                    cancelCall(store.guild.id, queue.id);
                }
            }
        }, Math.max(0, call.expiresAt - Date.now()));
        DisplayUtils.requestDisplayUpdate({
            store,
            queueId: queue.id,
        });
        return "Next player has been notified.";
    }
}