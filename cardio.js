/* ============================================================
   Ceinture cardio Bluetooth (Web Bluetooth, service standard « Heart Rate »)
   Indépendant de l'appareil d'entraînement. Le pouls est seulement affiché, jamais conservé
   après la séance.
   ============================================================ */
const PERIME = 5000; // ms sans mesure : le chiffre affiché n'est plus fiable

const cardio = {
  appareil: null,     // la ceinture choisie (null : aucune)
  bpm: null,          // dernière mesure
  contact: null,      // true / false si la ceinture le signale, null sinon
  derniere: 0,        // performance.now() de la dernière mesure
  enConnexion: false,
  dernierEssai: 0,
  simulation: null,   // fonction qui donne un pouls cible (test sans ceinture)
  ecouteurs: new Set(),

  disponible: () => Boolean(navigator.bluetooth),
  active() { return Boolean(this.appareil || this.simulation); },
  // mesure récente et contact correct
  valide() {
    return this.active() && this.bpm > 0 && this.contact !== false && performance.now() - this.derniere < PERIME;
  },
  // ok | contact | perdu | connexion | aucune
  etat() {
    if (!this.active()) return 'aucune';
    if (this.valide()) return 'ok';
    if (this.contact === false && performance.now() - this.derniere < PERIME) return 'contact';
    return this.enConnexion && !this.derniere ? 'connexion' : 'perdu';
  },
  prevenir(evenement) { for (const f of this.ecouteurs) f(evenement); },

  // Chrome affiche sa liste ; doit suivre un geste de l'utilisateur.
  async choisir() {
    const appareil = await navigator.bluetooth.requestDevice({ filters: [{ services: ['heart_rate'] }] });
    if (this.appareil && this.appareil !== appareil) this.oublier();
    this.appareil = appareil;
    appareil.addEventListener('gattserverdisconnected', () => this.prevenir('etat'));
    await this.connecter();
  },

  async connecter() {
    if (!this.appareil || this.enConnexion) return;
    this.enConnexion = true;
    this.dernierEssai = performance.now();
    this.prevenir('etat');
    try {
      const serveur = await this.appareil.gatt.connect();
      const service = await serveur.getPrimaryService('heart_rate');
      const mesure = await service.getCharacteristic('heart_rate_measurement');
      mesure.addEventListener('characteristicvaluechanged', (e) => this.lire(e.target.value));
      await mesure.startNotifications();
    } catch (err) {
      console.warn('Ceinture cardio :', err);
    } finally {
      this.enConnexion = false;
      this.prevenir('etat');
    }
  },

  oublier() {
    if (this.appareil?.gatt?.connected) this.appareil.gatt.disconnect();
    this.appareil = null;
    this.bpm = null;
    this.contact = null;
    this.derniere = 0;
    this.prevenir('etat');
  },

  // Format standard : octet de drapeaux, puis le pouls sur 8 ou 16 bits.
  lire(dv) {
    const drapeaux = dv.getUint8(0);
    const bpm = drapeaux & 1 ? dv.getUint16(1, true) : dv.getUint8(1);
    // bit 2 : la ceinture sait détecter le contact ; bit 1 : contact détecté
    this.contact = drapeaux & 4 ? Boolean(drapeaux & 2) : null;
    this.bpm = bpm;
    this.derniere = performance.now();
    this.prevenir('mesure');
  },

  // Plus de mesure depuis un moment : nouvelle tentative de connexion, toutes les 5 s au plus.
  surveiller() {
    if (!this.appareil || this.enConnexion) return;
    const maintenant = performance.now();
    if (maintenant - this.derniere < PERIME || maintenant - this.dernierEssai < PERIME) return;
    if (this.appareil.gatt.connected) this.appareil.gatt.disconnect();
    this.connecter();
  },

  // Test sans ceinture (?pouls=sim) : une mesure par seconde qui suit doucement le pouls cible.
  simuler(cible) {
    this.simulation = cible;
    let bpm = 72;
    setInterval(() => {
      bpm += (cible() - bpm) * 0.12 + (Math.random() - 0.5) * 3;
      const dv = new DataView(new ArrayBuffer(2));
      dv.setUint8(0, 0);
      dv.setUint8(1, Math.round(bpm));
      this.lire(dv);
    }, 1000);
  },
};
setInterval(() => { cardio.surveiller(); cardio.prevenir('etat'); }, 1000);
