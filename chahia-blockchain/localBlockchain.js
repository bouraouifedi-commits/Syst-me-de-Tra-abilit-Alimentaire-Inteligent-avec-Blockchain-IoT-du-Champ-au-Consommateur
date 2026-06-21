import crypto from "crypto";
import { computeTelemetryHash } from "./hashService.js";

class Block {
  constructor(index, timestamp, data, prevHash = "") {
    this.index = index;
    this.timestamp = timestamp;
    this.data = data;
    this.prevHash = prevHash;
    this.nonce = 0;
    this.hash = this.calculateHash();
  }

  calculateHash() {
    return crypto
      .createHash("sha256")
      .update(
        this.index +
        this.timestamp +
        JSON.stringify(this.data) +
        this.prevHash +
        this.nonce
      )
      .digest("hex");
  }

  // Preuve de travail simple
  mineBlock(difficulty = 2) {
    while (this.hash.substring(0, difficulty) !== Array(difficulty + 1).join("0")) {
      this.nonce++;
      this.hash = this.calculateHash();
    }
    console.log(`⛏️  Block mined: ${this.hash}`);
  }
}

class LocalBlockchain {
  constructor() {
    this.chain = [this.createGenesisBlock()];
    this.difficulty = 2;
    this.pendingData = [];
  }

  createGenesisBlock() {
    return new Block(0, Date.now(), { 
      msg: "Chahia Genesis Block", 
      version: "2.0",
      network: "ronin-saigon"
    }, "0");
  }

  getLatestBlock() {
    return this.chain[this.chain.length - 1];
  }

  addBlock(data) {
    // Calculer le hash de télémétrie
    const telemetryHash = computeTelemetryHash(data);
    
    const blockData = {
      ...data,
      telemetryHash,
      addedAt: new Date().toISOString()
    };

    const newBlock = new Block(
      this.chain.length,
      Date.now(),
      blockData,
      this.getLatestBlock().hash
    );

    // Miner le bloc (preuve de travail légère)
    newBlock.mineBlock(this.difficulty);
    
    this.chain.push(newBlock);
    
    // Émettre un événement (pour synchronisation UI)
    this.onBlockAdded?.(newBlock);
    
    return newBlock;
  }

  addPendingData(data) {
    this.pendingData.push({
      ...data,
      timestamp: Date.now()
    });
    
    // Si assez de données en attente, créer un bloc
    if (this.pendingData.length >= 5) {
      this.flushPendingData();
    }
  }

  flushPendingData() {
    if (this.pendingData.length === 0) return null;
    
    const batchData = {
      type: "batch",
      count: this.pendingData.length,
      items: [...this.pendingData]
    };
    
    this.pendingData = [];
    return this.addBlock(batchData);
  }

  isValid() {
    for (let i = 1; i < this.chain.length; i++) {
      const currentBlock = this.chain[i];
      const previousBlock = this.chain[i - 1];

      // Vérifier le hash
      if (currentBlock.hash !== currentBlock.calculateHash()) {
        return false;
      }

      // Vérifier la chaîne
      if (currentBlock.prevHash !== previousBlock.hash) {
        return false;
      }
    }
    return true;
  }

  getChain() {
    return this.chain;
  }

  getBlockByHash(hash) {
    return this.chain.find(block => block.hash === hash);
  }

  getBlockByIndex(index) {
    return this.chain[index] || null;
  }

  getDataByLotId(lotId) {
    const results = [];
    for (const block of this.chain) {
      if (block.data?.lotId === lotId) {
        results.push(block);
      }
    }
    return results;
  }

  getStats() {
    return {
      totalBlocks: this.chain.length,
      pendingData: this.pendingData.length,
      isValid: this.isValid(),
      latestBlock: this.getLatestBlock().hash,
      difficulty: this.difficulty
    };
  }

  // Callback quand un bloc est ajouté
  onBlockAdded(callback) {
    this.onBlockAdded = callback;
  }
}

export const blockchain = new LocalBlockchain();