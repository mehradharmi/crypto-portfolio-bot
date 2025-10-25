require('dotenv').config();
const { Telegraf } = require('telegraf');
const fs = require('fs').promises;
const cron = require('node-cron');

const priceService = require('./utils/price');
const gasService = require('./utils/gas');
const blockchainService = require('./utils/blockchain');
const chains = require('./config/chains.json');

const bot = new Telegraf(process.env.BOT_TOKEN);
const USERS_FILE = './data/users.json';

// Load users data
async function loadUsers() {
  try {
    const data = await fs.readFile(USERS_FILE, 'utf8');
    return JSON.parse(data);
  } catch {
    return {};
  }
}

// Save users data
async function saveUsers(users) {
  await fs.writeFile(USERS_FILE, JSON.stringify(users, null, 2));
}

// Start command
bot.start(async (ctx) => {
  const userId = ctx.from.id.toString();
  const users = await loadUsers();
  
  if (!users[userId]) {
    users[userId] = {
      wallets: {},
      botName: 'Crypto Tracker',
      notifications: true
    };
    await saveUsers(users);
  }

  ctx.reply(
    `🤖 Welcome to ${users[userId].botName}!\n\n` +
    `Commands:\n` +
    `/addwallet <chain> <address> - Add wallet\n` +
    `/portfolio - View your portfolio\n` +
    `/gas - Check ETH gas prices\n` +
    `/chains - List available chains\n` +
    `/addchain <key> <name> <rpc> <symbol> <coingeckoId> - Add custom chain\n` +
    `/rename <name> - Rename bot\n` +
    `/notifications - Toggle notifications`,
    { parse_mode: 'Markdown' }
  );
});

// Add wallet
bot.command('addwallet', async (ctx) => {
  const args = ctx.message.text.split(' ').slice(1);
  
  if (args.length < 2) {
    return ctx.reply('Usage: /addwallet <chain> <address>\nExample: /addwallet ethereum 0x742d35Cc6634C0532925a3b844Bc9e7595f0bEb');
  }

  const [chainKey, address] = args;
  
  if (!chains[chainKey]) {
    return ctx.reply(`❌ Unknown chain. Use /chains to see available chains.`);
  }

  if (!blockchainService.isValidAddress(address)) {
    return ctx.reply('❌ Invalid wallet address');
  }

  const userId = ctx.from.id.toString();
  const users = await loadUsers();
  
  if (!users[userId].wallets[chainKey]) {
    users[userId].wallets[chainKey] = [];
  }
  
  if (users[userId].wallets[chainKey].includes(address)) {
    return ctx.reply('⚠️ Wallet already added');
  }

  users[userId].wallets[chainKey].push(address);
  await saveUsers(users);

  ctx.reply(`✅ Wallet added to ${chains[chainKey].name}\n\nAddress: \`${address}\``, {
    parse_mode: 'Markdown'
  });
});

// View portfolio
bot.command('portfolio', async (ctx) => {
  const userId = ctx.from.id.toString();
  const users = await loadUsers();
  
  if (!users[userId] || Object.keys(users[userId].wallets).length === 0) {
    return ctx.reply('📭 No wallets added yet. Use /addwallet to add one.');
  }

  ctx.reply('⏳ Fetching your portfolio...');

  let totalUSD = 0;
  let portfolioText = `💼 **${users[userId].botName}**\n\n`;

  // Get all unique coingecko IDs
  const coingeckoIds = [...new Set(Object.keys(users[userId].wallets).map(
    chainKey => chains[chainKey]?.coingeckoId
  ))].filter(Boolean);

  const prices = await priceService.getMultiplePrices(coingeckoIds);

  for (const [chainKey, addresses] of Object.entries(users[userId].wallets)) {
    const chain = chains[chainKey];
    if (!chain) continue;

    const priceData = prices[chain.coingeckoId];
    if (!priceData) continue;

    portfolioText += `**${chain.name} (${chain.symbol})**\n`;

    for (const address of addresses) {
      const balance = await blockchainService.getBalance(address, chainKey);
      const valueUSD = parseFloat(balance) * priceData.usd;
      totalUSD += valueUSD;

      portfolioText += `└ ${parseFloat(balance).toFixed(4)} ${chain.symbol} ≈ $${valueUSD.toFixed(2)}\n`;
    }

    const change24h = priceData.usd_24h_change || 0;
    const changeEmoji = change24h >= 0 ? '📈' : '📉';
    portfolioText += `   ${changeEmoji} 24h: ${change24h.toFixed(2)}%\n\n`;
  }

  portfolioText += `━━━━━━━━━━━━━━━\n`;
  portfolioText += `💰 **Total: $${totalUSD.toFixed(2)} USD**\n`;
  portfolioText += `\n_Last updated: ${new Date().toLocaleString()}_`;

  ctx.reply(portfolioText, { parse_mode: 'Markdown' });
});

// Gas prices
bot.command('gas', async (ctx) => {
  ctx.reply('⏳ Fetching gas prices...');
  
  const gasData = await gasService.getEthGasPrice();
  const formatted = gasService.formatGasPrice(gasData);
  
  ctx.reply(formatted, { parse_mode: 'Markdown' });
});

// List chains
bot.command('chains', (ctx) => {
  let text = '⛓️ **Available Chains:**\n\n';
  
  for (const [key, chain] of Object.entries(chains)) {
    text += `• \`${key}\` - ${chain.name} (${chain.symbol})\n`;
  }
  
  text += '\n💡 Use /addchain to add custom chains';
  
  ctx.reply(text, { parse_mode: 'Markdown' });
});

// Add custom chain
bot.command('addchain', async (ctx) => {
  const args = ctx.message.text.split(' ').slice(1);
  
  if (args.length < 5) {
    return ctx.reply(
      'Usage: /addchain <key> <name> <rpc> <symbol> <coingeckoId>\n\n' +
      'Example:\n' +
      '/addchain avalanche Avalanche https://api.avax.network/ext/bc/C/rpc AVAX avalanche-2'
    );
  }

  const [key, name, rpc, symbol, coingeckoId] = args;

  blockchainService.addCustomChain(key, {
    name,
    rpc,
    chainId: 0, // Dynamic chains don't need exact chainId
    symbol,
    coingeckoId
  });

  ctx.reply(`✅ Custom chain added: ${name} (${symbol})`);
});

// Rename bot
bot.command('rename', async (ctx) => {
  const name = ctx.message.text.split(' ').slice(1).join(' ');
  
  if (!name) {
    return ctx.reply('Usage: /rename <new name>\nExample: /rename My Crypto Bot');
  }

  const userId = ctx.from.id.toString();
  const users = await loadUsers();
  users[userId].botName = name;
  await saveUsers(users);

  ctx.reply(`✅ Bot renamed to: ${name}`);
});

// Toggle notifications
bot.command('notifications', async (ctx) => {
  const userId = ctx.from.id.toString();
  const users = await loadUsers();
  
  users[userId].notifications = !users[userId].notifications;
  await saveUsers(users);

  const status = users[userId].notifications ? 'enabled ✅' : 'disabled ❌';
  ctx.reply(`Notifications ${status}`);
});

// Auto gas updates every hour
cron.schedule('0 * * * *', async () => {
  const users = await loadUsers();
  const gasData = await gasService.getEthGasPrice();
  
  for (const userId of Object.keys(users)) {
    if (users[userId].notifications) {
      try {
        await bot.telegram.sendMessage(
          userId,
          `⛽ Hourly Gas Update:\n\n${gasService.formatGasPrice(gasData)}`,
          { parse_mode: 'Markdown' }
        );
      } catch (error) {
        console.error(`Failed to send to ${userId}:`, error.message);
      }
    }
  }
});

// Error handling
bot.catch((err, ctx) => {
  console.error('Bot error:', err);
  ctx.reply('❌ An error occurred. Please try again.');
});

// Launch bot
bot.launch()
  .then(() => console.log('✅ Bot started successfully!'))
  .catch(err => console.error('❌ Failed to start bot:', err));

// Graceful shutdown
process.once('SIGINT', () => bot.stop('SIGINT'));
process.once('SIGTERM', () => bot.stop('SIGTERM'));
