import { SlashCommandBuilder, ChatInputCommandInteraction, PermissionFlagsBits, TextChannel } from "discord.js";
import { DataSource } from "typeorm";
import { Event } from "../models/event";
import { Winner } from "../models/winner";
import { User } from "../models/user";
import { envs } from "../config/envs";

export const FinishData = new SlashCommandBuilder()
  .setName("finish")
  .setDescription("Finaliza o evento trimestral atual (apenas dono do servidor)")
  .setDefaultMemberPermissions(PermissionFlagsBits.Administrator);

export async function FinishExecute(
  interaction: ChatInputCommandInteraction,
  AppDataSource: DataSource
) {
  if (interaction.guild?.ownerId !== interaction.user.id) {
    await interaction.reply({
      content: "❌ Apenas o dono do servidor pode executar este comando!",
      ephemeral: true,
    });
    return;
  }

  await interaction.deferReply();

  try {
    const eventRepository = AppDataSource.getRepository(Event);
    const userRepository = AppDataSource.getRepository(User);

    const activeEvent = await eventRepository.findOne({
      where: { isActive: true },
    });

    if (!activeEvent) {
      await interaction.editReply({
        content: "❌ Não há nenhum evento ativo para finalizar!",
      });
      return;
    }

    const topUsers = await userRepository.find({
      order: { aura: "DESC" },
      take: 1,
    });

    if (topUsers.length === 0) {
      await interaction.editReply({
        content: "❌ Nenhum usuário participou do evento!",
      });
      return;
    }

    const winnerUser = topUsers[0];

    // Tudo no banco numa transação só: ou fecha o evento E zera o ranking, ou nada muda.
    await AppDataSource.transaction(async (manager) => {
      const winner = manager.create(Winner, {
        discordId: winnerUser.discordId,
        finalAura: winnerUser.aura,
        eventId: activeEvent.id,
        event: activeEvent,
      });
      await manager.save(winner);

      activeEvent.isActive = false;
      await manager.save(activeEvent);

      // delete({}) é recusado pelo TypeORM 0.3 ("Empty criteria(s) are not allowed").
      await manager.createQueryBuilder().delete().from(User).execute();
    });

    // Anuncia só depois que o banco foi de fato atualizado.
    const channel = await interaction.client.channels.fetch(envs.AURA_CHANNEL_ID);
    if (channel && channel instanceof TextChannel) {
      const discordUser = await interaction.client.users.fetch(winnerUser.discordId);
      await channel.send(
        `🏆🎉 **EVENTO TRIMESTRAL FINALIZADO!** 🎉🏆\n\n` +
        `Parabéns <@${winnerUser.discordId}> (${discordUser.username})!\n` +
        `Você venceu o evento com **${winnerUser.aura}** de aura!\n\n` +
        `O ranking foi zerado para o próximo evento! 💪`
      );
    }

    await interaction.editReply({
      content:
        `✅ **EVENTO FINALIZADO COM SUCESSO!** 🎉\n\n` +
        `🏆 **Vencedor:** <@${winnerUser.discordId}>\n` +
        `💪 **Aura Final:** ${winnerUser.aura}\n\n` +
        `Todos os participantes foram removidos do ranking.\n` +
        `Use \`/start\` para iniciar um novo evento.`
    });

    console.log(`Vencedor registrado: ${winnerUser.discordId} com ${winnerUser.aura} aura`);
  } catch (error) {
    console.error("Erro ao finalizar evento:", error);
    await interaction.editReply({
      content: "❌ Erro ao finalizar o evento. Verifique os logs.",
    });
  }
}
