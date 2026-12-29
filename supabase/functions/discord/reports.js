/**
 * /bug and /pedido on Discord: each opens a form, and what is sent is saved and posted in the
 * reports channel, by the bot Blopino. Discord calls it over HTTP, so the bot is never "online".
 * No Deno or database here, so Node can test it (reports.test.js); index.js plugs those in.
 *
 * API
 *   COMMANDS                         what scripts/register-discord-commands.js registers
 *   createHandler({ publicKey, save, post, reply, clear, background })   (Request) -> Response
 *     save(report)                   -> the report's number, or null when over the limits
 *     post(message)                  send to the reports channel -> that channel's id
 *     reply(interaction, text)       replace the "thinking" message only the sender sees
 *     clear(interaction)             remove that message
 *     background(promise)            keep working after the response
 */
const PING = 1, COMMAND = 2, MODAL_SUBMIT = 5;                 // what Discord sends
const PONG = 1, DEFERRED = 5, MODAL = 9, EPHEMERAL = 64;       // what it gets back
const LABEL = 18, SELECT = 3, TEXT = 4, PARAGRAPH = 2;         // form parts
const MAX_REQUEST = 64 * 1024;
const MAX_AGE_S = 300;   // an older signed request is a replay

const option = (value) => ({ label: value, value });
const PLACES = ['Ponte 25 de Abril', 'Aeroporto de Lisboa', 'Estação do Oriente', 'Escritório (arena)', 'Menu', 'Outro sítio'];
const MODES = ['Free-for-all', 'Zombies', 'Arena 1v1', 'Não sei / não se aplica'];

const text = (id, label, placeholder, required = true) => ({
  type: LABEL, label,
  component: { type: TEXT, custom_id: id, style: PARAGRAPH, max_length: 1000, required, placeholder }
});
const choice = (id, label, values) => ({
  type: LABEL, label,
  component: { type: SELECT, custom_id: id, required: false, placeholder: 'Escolhe (opcional)', options: values.map(option) }
});

/** One per command: its form, and how its reports look in the channel. */
const FORMS = {
  bug: {
    kind: 'bug', noun: 'Bug', icon: '🐛', colour: 0xd9483b,
    description: 'Reportar um bug do Airblops',
    components: [
      text('body', 'O que aconteceu?', 'O que viste, e o que esperavas que acontecesse'),
      choice('place', 'Onde?', PLACES),
      choice('mode', 'Em que modo?', MODES),
      text('steps', 'Como se repete?', 'O que estavas a fazer. Acontece sempre?', false)
    ]
  },
  pedido: {
    kind: 'request', noun: 'Pedido', icon: '💡', colour: 0xf2a33a,
    description: 'Pedir ou sugerir algo para o Airblops',
    components: [text('body', 'O que gostavas de ver no jogo?', 'Uma arma, um mapa, um modo, uma mudança…')]
  }
};

export const COMMANDS = Object.entries(FORMS).map(([name, { description }]) => ({
  type: 1, name, description,
  contexts: [0],            // in a server, not in private messages
  integration_types: [0]    // installed in a server, not on a person's account
}));

const bytes = (hex) => Uint8Array.from(hex.match(/../g) ?? [], (b) => parseInt(b, 16));

/** Did Discord send this? Anyone can call the function's URL, so nothing is read before this. */
async function signedByDiscord(req, body, publicKey) {
  const signature = req.headers.get('x-signature-ed25519') ?? '';
  const timestamp = req.headers.get('x-signature-timestamp') ?? '';
  if (!/^[0-9a-f]{128}$/i.test(signature) || !/^\d+$/.test(timestamp)) return false;
  if (Math.abs(Date.now() / 1000 - Number(timestamp)) > MAX_AGE_S) return false;
  const key = await crypto.subtle.importKey('raw', bytes(publicKey), 'Ed25519', false, ['verify']);
  return crypto.subtle.verify('Ed25519', key, bytes(signature), new TextEncoder().encode(timestamp + body));
}

function readReport(form, interaction) {
  const answers = {};
  for (const { component } of interaction.data.components) {
    answers[component.custom_id] = (component.value ?? component.values?.[0] ?? '').trim().slice(0, 1000) || null;
  }
  const user = interaction.member?.user ?? interaction.user;
  return {
    kind: form.kind, body: answers.body, place: answers.place ?? null, mode: answers.mode ?? null, steps: answers.steps ?? null,
    discordId: user.id, discordName: (user.global_name || user.username).slice(0, 80)
  };
}

function channelMessage(form, id, report) {
  const field = (name, value, inline) => (value ? [{ name, value, inline }] : []);
  return {
    embeds: [{
      title: `${form.icon} ${form.noun} #${id}`,
      description: report.body,
      color: form.colour,
      fields: [...field('Onde', report.place, true), ...field('Modo', report.mode, true), ...field('Como se repete', report.steps, false)],
      footer: { text: report.discordName }
    }],
    allowed_mentions: { parse: [] }
  };
}

export function createHandler({ publicKey, save, post, reply, clear, background }) {
  async function receive(form, interaction) {
    const report = readReport(form, interaction);
    if (!report.body) return reply(interaction, 'Faltou escrever a mensagem. Tenta outra vez.');
    let id;
    try {
      id = await save(report);
    } catch (e) {
      console.error('Report not saved:', e.message);
      // (their text goes back to them, so it isn't lost)
      return reply(interaction, `Não consegui guardar. Tenta outra vez daqui a pouco. O que escreveste:\n>>> ${report.body}`);
    }
    if (id === null) return reply(interaction, `Já chegaram muitos na última hora. Tenta mais tarde. O que escreveste:\n>>> ${report.body}`);
    try {
      const channel = await post(channelMessage(form, id, report));
      // Sent from the reports channel itself: the report is right there, so no second message
      if (channel && channel === interaction.channel_id) return clear(interaction);
    } catch (e) {
      console.error(`Report ${id} saved but not posted:`, e.message);
    }
    return reply(interaction, `Obrigado! ${form.noun} #${id} recebido.`);
  }

  return async (req) => {
    if (req.method !== 'POST') return new Response('Not found', { status: 404 });
    if (Number(req.headers.get('content-length')) > MAX_REQUEST) return new Response('Too large', { status: 413 });
    const body = await req.text();
    if (!(await signedByDiscord(req, body, publicKey))) return new Response('Bad signature', { status: 401 });

    const interaction = JSON.parse(body);
    if (interaction.type === PING) return Response.json({ type: PONG });
    const name = interaction.type === COMMAND ? interaction.data.name : interaction.data?.custom_id;
    const form = Object.hasOwn(FORMS, name ?? '') ? FORMS[name] : null;
    if (form && interaction.type === COMMAND) {
      return Response.json({ type: MODAL, data: { custom_id: name, title: form.description, components: form.components } });
    }
    if (form && interaction.type === MODAL_SUBMIT) {
      // Discord waits 3 seconds: answer now, save after
      background(receive(form, interaction).catch((e) => console.error('Reply failed:', e.message)));
      return Response.json({ type: DEFERRED, data: { flags: EPHEMERAL } });
    }
    return new Response('Unknown interaction', { status: 400 });
  };
}
