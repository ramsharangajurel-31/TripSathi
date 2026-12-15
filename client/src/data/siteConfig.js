// Contact details shown in the footer. Leave a field empty ("") to hide it.
// Use the business's own details: nothing here is filled in for you.
export const CONTACT = {
  email: "", // for example "hello@your-site.com"
  phone: "", // for example "+977 98XXXXXXXX"
  whatsapp: "", // digits with the country code, for example "97798XXXXXXXX"
};

export const hasContact = () => Object.values(CONTACT).some(Boolean);
