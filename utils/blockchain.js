const { ethers } = require('ethers');
const chains = require('../config/chains.json');

class BlockchainService {
  constructor() {
    this.providers = {};
    this.initializeProviders();
  }

  initializeProviders() {
    for (const [key, chain] of Object.entries(chains)) {
      this.providers[key] = new ethers.JsonRpcProvider(chain.rpc);
    }
  }

  async getBalance(address, chainKey) {
    try {
      const provider = this.providers[chainKey];
      if (!provider) throw new Error('Invalid chain');

      const balance = await provider.getBalance(address);
      return ethers.formatEther(balance);
    } catch (error) {
      console.error(`Balance fetch error for ${chainKey}:`, error.message);
      return '0';
    }
  }

  async getMultipleBalances(address, chainKeys) {
    const balances = {};
    
    for (const chainKey of chainKeys) {
      balances[chainKey] = await this.getBalance(address, chainKey);
    }
    
    return balances;
  }

  addCustomChain(key, config) {
    chains[key] = config;
    this.providers[key] = new ethers.JsonRpcProvider(config.rpc);
  }

  isValidAddress(address) {
    return ethers.isAddress(address);
  }
}

module.exports = new BlockchainService();
