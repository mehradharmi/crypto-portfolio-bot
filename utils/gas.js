const axios = require('axios');

class GasService {
  constructor() {
    this.apiKey = process.env.ETHERSCAN_API_KEY;
  }

  async getEthGasPrice() {
    try {
      const response = await axios.get(
        `https://api.etherscan.io/api`,
        {
          params: {
            module: 'gastracker',
            action: 'gasoracle',
            apikey: this.apiKey
          }
        }
      );

      if (response.data.status === '1') {
        return response.data.result;
      }
      return null;
    } catch (error) {
      console.error('Gas price fetch error:', error.message);
      return null;
    }
  }

  formatGasPrice(gasData) {
    if (!gasData) return '❌ Unable to fetch gas prices';

    return `
⛽ **ETH Gas Prices**

🐌 Slow: ${gasData.SafeGasPrice} Gwei
⚡ Standard: ${gasData.ProposeGasPrice} Gwei
🚀 Fast: ${gasData.FastGasPrice} Gwei

_Updated: ${new Date().toLocaleTimeString()}_
    `.trim();
  }
}

module.exports = new GasService();
