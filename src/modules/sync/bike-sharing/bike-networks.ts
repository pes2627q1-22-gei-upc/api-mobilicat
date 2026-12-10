/**
 * Display data of the GBFS networks in OTP's router-config.json, keyed by
 * network id. OTP only gives the id and the url, and the feeds' own
 * system_information is not usable as is (Bicing calls itself "Bike
 * Barcelona"; AMBici gives Europe/Berlin, its operator's time zone, not the
 * system's). An unknown network falls back to its id as name, so adding a
 * feed to OTP never breaks the sync.
 */
export interface BikeNetworkInfo {
  name: string;
  url?: string;
  phone?: string;
  email?: string;
}

export const BIKE_NETWORKS: Readonly<Record<string, BikeNetworkInfo>> = {
  bicing: { name: 'Bicing', url: 'https://www.bicing.barcelona' },
  ambici: {
    name: 'AMBici',
    url: 'https://www.ambici.cat',
    phone: '+34 900 747 152',
    email: 'info@ambici.cat',
  },
};

export const BIKE_NETWORK_TIMEZONE = 'Europe/Madrid';
