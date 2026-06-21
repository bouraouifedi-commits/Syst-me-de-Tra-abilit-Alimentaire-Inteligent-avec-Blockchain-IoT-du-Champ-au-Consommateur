// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

contract ChahiaTraceabilityV2 {
    // ============ ENUMS & STRUCTS ============
    
    enum Role { NONE, PRODUCER, PROCESSOR, TRANSPORTER, DISTRIBUTOR, ORACLE, AUDITOR }
    
    enum Status { 
        CREATED, 
        HARVESTED, 
        PROCESSED, 
        PACKAGED, 
        IN_TRANSIT, 
        AT_WAREHOUSE, 
        DELIVERED, 
        FOR_SALE, 
        SOLD 
    }
    
    // Données IoT complètes
    struct SensorReading {
        uint256 timestamp;
        int16 tempX10;          // Température × 10 (-400 à 850 = -40.0°C à 85.0°C)
        uint16 humX10;          // Humidité × 10 (0 à 1000 = 0.0% à 100.0%)
        int32 latX1e6;          // Latitude × 1,000,000
        int32 lngX1e6;          // Longitude × 1,000,000
        uint16 speedKph;        // Vitesse en km/h (0-65535)
        uint16 rpm;             // RPM moteur (0-65535)
        bool irDetection;       // Détection IR
        uint16 poidsCl;         // Volume en centilitres
        bool obdConnected;      // Statut OBD
        bytes32 dataHash;       // Hash Keccak256 de toutes les données
    }
    
    // Données OBD2 étendues
    struct OBDReading {
        uint8 engineLoadPct;    // Charge moteur 0-100%
        uint8 throttlePct;      // Position accélérateur 0-100%
        uint8 fuelLevelPct;     // Niveau carburant 0-100%
        uint8 engineHealth;      // Score santé moteur 0-100
        bool milOn;             // Check Engine light
        uint8 dtcCount;         // Nombre de codes défaut
        uint16 batteryMv;       // Tension batterie en mV
        bytes32 obdHash;        // Hash Keccak256 des données OBD2
    }
    
    // Événement de traçabilité
    struct TraceEvent {
        uint256 timestamp;
        address actor;
        Status status;
        string note;
        string ipfsCid;         // CID IPFS pour documents/certificats
    }
    
    // Lot complet
    struct Lot {
        string lotId;
        string productName;
        string productType;     // Type de produit (viande, légume, etc.)
        address owner;
        Status status;
        uint256 createdAt;
        uint256 updatedAt;
        string[] documents;     // CIDs IPFS
        TraceEvent[] history;
        bool exists;
    }
    
    // ============ STORAGE ============
    
    mapping(string => Lot) private lots;
    mapping(string => SensorReading[]) private telemetryByLot;
    mapping(string => OBDReading[]) private obdByLot;
    mapping(address => Role) public roles;
    mapping(address => bool) public isActive;
    
    uint256 public lotCount;
    uint256 public telemetryCount;
    
    // ============ EVENTS ============
    
    event RoleGranted(address indexed user, Role role, address indexed grantor);
    event RoleRevoked(address indexed user, address indexed revoker);
    event LotCreated(string indexed lotId, string productName, address indexed owner);
    event LotStatusUpdated(string indexed lotId, Status status, address indexed actor, string note);
    event DocumentAdded(string indexed lotId, string ipfsCid, address indexed actor);
    event TelemetryAdded(string indexed lotId, uint256 timestamp, bytes32 dataHash, address indexed oracle);
    event OBDDataAdded(string indexed lotId, uint256 timestamp, bytes32 obdHash, address indexed oracle);
    event DataVerified(string indexed lotId, bytes32 dataHash, bool valid);
    
    // ============ MODIFIERS ============
    
    modifier onlyRole(Role r) {
        require(roles[msg.sender] == r, "Chahia: Not authorized");
        require(isActive[msg.sender], "Chahia: Account inactive");
        _;
    }
    
    modifier lotExists(string memory lotId) {
        require(lots[lotId].exists, "Chahia: Lot not found");
        _;
    }
    
    modifier validAddress(address addr) {
        require(addr != address(0), "Chahia: Invalid address");
        _;
    }
    
    // ============ CONSTRUCTOR ============
    
    constructor() {
        // Le déployeur devient le PRODUCER principal
        roles[msg.sender] = Role.PRODUCER;
        isActive[msg.sender] = true;
        emit RoleGranted(msg.sender, Role.PRODUCER, msg.sender);
    }
    
    // ============ ROLE MANAGEMENT ============
    
    function grantRole(address user, Role role) 
        external 
        onlyRole(Role.PRODUCER) 
        validAddress(user) 
    {
        require(role != Role.NONE, "Chahia: Cannot grant NONE role");
        roles[user] = role;
        isActive[user] = true;
        emit RoleGranted(user, role, msg.sender);
    }
    
    function revokeRole(address user) 
        external 
        onlyRole(Role.PRODUCER) 
        validAddress(user) 
    {
        require(user != msg.sender, "Chahia: Cannot revoke own role");
        roles[user] = Role.NONE;
        isActive[user] = false;
        emit RoleRevoked(user, msg.sender);
    }
    
    function setActive(address user, bool active) 
        external 
        onlyRole(Role.PRODUCER) 
        validAddress(user) 
    {
        isActive[user] = active;
    }
    
    // ============ LOT MANAGEMENT ============
    
    function createLot(
        string calldata lotId,
        string calldata productName,
        string calldata productType,
        string calldata note
    )
        external
        onlyRole(Role.PRODUCER)
    {
        require(bytes(lotId).length > 0, "Chahia: Empty lotId");
        require(bytes(productName).length > 0, "Chahia: Empty productName");
        require(!lots[lotId].exists, "Chahia: Lot already exists");
        
        Lot storage lot = lots[lotId];
        lot.lotId = lotId;
        lot.productName = productName;
        lot.productType = productType;
        lot.owner = msg.sender;
        lot.status = Status.CREATED;
        lot.createdAt = block.timestamp;
        lot.updatedAt = block.timestamp;
        lot.exists = true;
        
        lot.history.push(TraceEvent({
            timestamp: block.timestamp,
            actor: msg.sender,
            status: Status.CREATED,
            note: note,
            ipfsCid: ""
        }));
        
        lotCount++;
        
        emit LotCreated(lotId, productName, msg.sender);
        emit LotStatusUpdated(lotId, Status.CREATED, msg.sender, note);
    }
    
    function addDocument(
        string calldata lotId,
        string calldata cid
    )
        external
        lotExists(lotId)
    {
        require(bytes(cid).length > 0, "Chahia: Empty CID");
        require(
            msg.sender == lots[lotId].owner || roles[msg.sender] != Role.NONE,
            "Chahia: Not allowed"
        );
        
        lots[lotId].documents.push(cid);
        lots[lotId].updatedAt = block.timestamp;
        
        emit DocumentAdded(lotId, cid, msg.sender);
    }
    
    function updateStatus(
        string calldata lotId,
        Status newStatus,
        string calldata note,
        string calldata cid
    )
        external
        lotExists(lotId)
    {
        Lot storage lot = lots[lotId];
        
        // Validation de progression logique
        require(uint8(newStatus) >= uint8(lot.status), "Chahia: Invalid status progression");
        
        // Validation des rôles par statut
        _validateStatusRole(newStatus);
        
        lot.status = newStatus;
        lot.owner = msg.sender;
        lot.updatedAt = block.timestamp;
        
        lot.history.push(TraceEvent({
            timestamp: block.timestamp,
            actor: msg.sender,
            status: newStatus,
            note: note,
            ipfsCid: cid
        }));
        
        if (bytes(cid).length > 0) {
            lot.documents.push(cid);
            emit DocumentAdded(lotId, cid, msg.sender);
        }
        
        emit LotStatusUpdated(lotId, newStatus, msg.sender, note);
    }
    
    function _validateStatusRole(Status status) internal view {
        if (status == Status.HARVESTED || status == Status.CREATED) {
            require(roles[msg.sender] == Role.PRODUCER, "Chahia: Need PRODUCER");
        } else if (status == Status.PROCESSED || status == Status.PACKAGED) {
            require(roles[msg.sender] == Role.PROCESSOR, "Chahia: Need PROCESSOR");
        } else if (status == Status.IN_TRANSIT) {
            require(roles[msg.sender] == Role.TRANSPORTER, "Chahia: Need TRANSPORTER");
        } else if (status == Status.AT_WAREHOUSE || status == Status.DELIVERED || 
                   status == Status.FOR_SALE || status == Status.SOLD) {
            require(roles[msg.sender] == Role.DISTRIBUTOR, "Chahia: Need DISTRIBUTOR");
        }
    }
    
    // ============ TELEMETRY MANAGEMENT ============
    
    function addTelemetry(
        string calldata lotId,
        uint256 timestamp,
        int16 tempX10,
        uint16 humX10,
        int32 latX1e6,
        int32 lngX1e6,
        uint16 speedKph,
        uint16 rpm,
        bool irDetection,
        uint16 poidsCl,
        bool obdConnected,
        bytes32 dataHash
    )
        external
        onlyRole(Role.ORACLE)
        lotExists(lotId)
    {
        telemetryByLot[lotId].push(SensorReading({
            timestamp: timestamp,
            tempX10: tempX10,
            humX10: humX10,
            latX1e6: latX1e6,
            lngX1e6: lngX1e6,
            speedKph: speedKph,
            rpm: rpm,
            irDetection: irDetection,
            poidsCl: poidsCl,
            obdConnected: obdConnected,
            dataHash: dataHash
        }));
        
        telemetryCount++;
        
        emit TelemetryAdded(lotId, timestamp, dataHash, msg.sender);
    }
    
    function addOBDData(
        string calldata lotId,
        uint8 engineLoadPct,
        uint8 throttlePct,
        uint8 fuelLevelPct,
        uint8 engineHealth,
        bool milOn,
        uint8 dtcCount,
        uint16 batteryMv,
        bytes32 obdHash
    )
        external
        onlyRole(Role.ORACLE)
        lotExists(lotId)
    {
        obdByLot[lotId].push(OBDReading({
            engineLoadPct: engineLoadPct,
            throttlePct: throttlePct,
            fuelLevelPct: fuelLevelPct,
            engineHealth: engineHealth,
            milOn: milOn,
            dtcCount: dtcCount,
            batteryMv: batteryMv,
            obdHash: obdHash
        }));
        
        emit OBDDataAdded(lotId, block.timestamp, obdHash, msg.sender);
    }
    
    // ============ VERIFICATION ============
    
    function verifyDataIntegrity(
        string calldata lotId,
        uint256 telemetryIndex,
        bytes32 expectedHash
    )
        external
        view
        lotExists(lotId)
        returns (bool valid)
    {
        require(telemetryIndex < telemetryByLot[lotId].length, "Chahia: Invalid index");
        SensorReading storage reading = telemetryByLot[lotId][telemetryIndex];
        
        // Vérifier que le hash on-chain correspond au hash fourni
        valid = (reading.dataHash == expectedHash);
        return valid;
    }
    
    // ============ QUERY FUNCTIONS ============
    
    function getLot(string calldata lotId)
        external
        view
        lotExists(lotId)
        returns (
            string memory productName,
            string memory productType,
            address owner,
            Status status,
            uint256 createdAt,
            uint256 updatedAt,
            uint256 docCount,
            uint256 historyCount
        )
    {
        Lot storage lot = lots[lotId];
        return (
            lot.productName,
            lot.productType,
            lot.owner,
            lot.status,
            lot.createdAt,
            lot.updatedAt,
            lot.documents.length,
            lot.history.length
        );
    }
    
    function getTelemetryByIndex(string calldata lotId, uint256 index)
        external
        view
        lotExists(lotId)
        returns (SensorReading memory)
    {
        require(index < telemetryByLot[lotId].length, "Chahia: Telemetry index out of range");
        return telemetryByLot[lotId][index];
    }
    
    function getTelemetryCount(string calldata lotId)
        external
        view
        lotExists(lotId)
        returns (uint256)
    {
        return telemetryByLot[lotId].length;
    }
    
    function getLatestTelemetry(string calldata lotId)
        external
        view
        lotExists(lotId)
        returns (bool exists, SensorReading memory reading)
    {
        uint256 len = telemetryByLot[lotId].length;
        if (len == 0) return (false, SensorReading(0, 0, 0, 0, 0, 0, 0, false, 0, false, bytes32(0)));
        return (true, telemetryByLot[lotId][len - 1]);
    }
    
    function getOBDByIndex(string calldata lotId, uint256 index)
        external
        view
        lotExists(lotId)
        returns (OBDReading memory)
    {
        require(index < obdByLot[lotId].length, "Chahia: OBD index out of range");
        return obdByLot[lotId][index];
    }
    
    function getDocument(string calldata lotId, uint256 index)
        external
        view
        lotExists(lotId)
        returns (string memory)
    {
        require(index < lots[lotId].documents.length, "Chahia: Doc index out of range");
        return lots[lotId].documents[index];
    }
    
    function getHistoryEvent(string calldata lotId, uint256 index)
        external
        view
        lotExists(lotId)
        returns (TraceEvent memory)
    {
        require(index < lots[lotId].history.length, "Chahia: History index out of range");
        return lots[lotId].history[index];
    }
}