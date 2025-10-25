const axios = require('axios');

class PriceService {
  constructor() {
    this.cache = new Map();
    this.cacheTimeout = 60000; // 1 minute
  }

  async getTokenPrice(coingeckoId) {
    const cached = this.cache.get(coingeckoId);
    if (cached && Date.now() - cached.timestamp < this.cacheTimeout) {
      return cached.data;
    }

    try {
      const response = await axios.get(
        `https://api.coingecko.com/api/v3/simple/price`,
        {
          params: {
            ids: coingeckoId,
            vs_currencies: 'usd',
            include_24hr_change: true
          }
        }
      );

      const data = response.data[coingeckoId];
      this.cache.set(coingeckoId, { data, timestamp: Date.now() });
      return data;
    } catch (error) {
      console.error('Price fetch error:', error.message);
      return null;
    }
  }

  async getMultiplePrices(coingeckoIds) {
    try {
      const response = await axios.get(
        `https://api.coingecko.com/api/v3/simple/price`,
        {
          params: {
            ids: coingeckoIds.join(','),
            vs_currencies: 'usd',
            include_24hr_change: true
          }
        }
      );
      return response.data;
    } catch (error) {
      console.error('Multiple prices fetch error:', error.message);
      return {};
    }
  }
}

module.exports = new PriceService();
