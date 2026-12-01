module.exports = (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Cache-Control', 'no-store, max-age=0');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  const rawCountry =
    req.headers['x-vercel-ip-country'] ||
    req.headers['cf-ipcountry'] ||
    '';
  const country = String(rawCountry).trim().toUpperCase();
  const validCountry = /^[A-Z]{2}$/.test(country) && country !== 'XX' ? country : null;

  return res.status(200).json({ country: validCountry });
};
