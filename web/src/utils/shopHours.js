export const getMinutesFromTime = (value) => {
  if (!/^([01]?\d|2[0-3]):[0-5]\d$/.test(value)) return null;
  const [hours, minutes] = value.split(":").map(Number);
  return hours * 60 + minutes;
};

export const isShopOpenNow = (shop) => {
  const openMinutes = getMinutesFromTime(shop?.openTime);
  const closeMinutes = getMinutesFromTime(shop?.closeTime);

  if (openMinutes === null || closeMinutes === null) {
    return null;
  }

  const now = new Date();
  const currentMinutes = now.getHours() * 60 + now.getMinutes();

  if (closeMinutes < openMinutes) return currentMinutes >= openMinutes || currentMinutes <= closeMinutes;
  return currentMinutes >= openMinutes && currentMinutes <= closeMinutes;
};
