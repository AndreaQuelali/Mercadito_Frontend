/** Must match TERMS_VERSION in the backend (src/config/terms.ts). */
export const TERMS_VERSION = '2026-12-01';
export const TERMS_UPDATED = '1 de diciembre de 2026';
export const CONTACT_EMAIL = 'soporte@mercadito.app';

export interface LegalSection {
  title: string;
  paragraphs: string[];
}

export interface LegalDoc {
  title: string;
  intro: string;
  sections: LegalSection[];
}

export const TERMS_DOC: LegalDoc = {
  title: 'Términos y condiciones',
  intro:
    'Estas condiciones regulan el uso de Mercadito, un espacio que conecta a compradores con los puestos de su mercado local. Al crear una cuenta aceptas lo que sigue.',
  sections: [
    {
      title: 'Qué es Mercadito',
      paragraphs: [
        'Mercadito es una plataforma que permite a los puestos publicar productos y a los compradores hacer pedidos. Mercadito no vende los productos: cada venta es un acuerdo entre comprador y vendedor.',
      ],
    },
    {
      title: 'Tu cuenta',
      paragraphs: [
        'Una sola cuenta sirve para comprar y para vender. Debes dar datos verdaderos y mantener tu contraseña en secreto. Eres responsable de lo que ocurra con tu cuenta.',
      ],
    },
    {
      title: 'Compras y entregas',
      paragraphs: [
        'Al confirmar un pedido te comprometes a retirarlo o recibirlo y a pagarlo según el método acordado con el puesto. El estado del pedido se actualiza desde tu cuenta.',
      ],
    },
    {
      title: 'Vendedores',
      paragraphs: [
        'Quien vende debe publicar información real de sus productos, precios y disponibilidad, y cumplir los pedidos que acepta. Mercadito puede suspender puestos que incumplan estas condiciones.',
      ],
    },
    {
      title: 'Conductas no permitidas',
      paragraphs: [
        'No se permite publicar productos ilegales o engañosos, suplantar a otras personas, intentar acceder a cuentas ajenas ni usar la plataforma para enviar spam.',
      ],
    },
    {
      title: 'Cambios en estas condiciones',
      paragraphs: [
        'Podemos actualizar estos términos. Si cambian, te pediremos aceptarlos de nuevo la próxima vez que inicies sesión.',
      ],
    },
    {
      title: 'Contacto',
      paragraphs: [`Si tienes dudas, escríbenos a ${CONTACT_EMAIL} o usa el formulario de la página de ayuda.`],
    },
  ],
};

export const PRIVACY_DOC: LegalDoc = {
  title: 'Política de privacidad',
  intro:
    'Explicamos qué datos guardamos, para qué los usamos y qué control tienes sobre ellos.',
  sections: [
    {
      title: 'Datos que guardamos',
      paragraphs: [
        'Tu nombre, correo, contraseña (cifrada), direcciones de entrega, pedidos y reseñas. Si vendes, también los datos de tu puesto.',
      ],
    },
    {
      title: 'Para qué los usamos',
      paragraphs: [
        'Para gestionar tu cuenta y tus pedidos, enviarte avisos sobre ellos y mantener la plataforma segura. No vendemos tus datos.',
      ],
    },
    {
      title: 'Qué ven los demás',
      paragraphs: [
        'El vendedor ve tu nombre y los datos de entrega de los pedidos que le haces. Tus reseñas muestran tu nombre. Tu correo no se muestra a otros usuarios.',
      ],
    },
    {
      title: 'Asistente de Mercadito',
      paragraphs: [
        'Las preguntas que escribes al asistente se procesan con un servicio de inteligencia artificial para responderte. No incluyas datos sensibles en esos mensajes.',
        'Si usas la voz del asistente, tu grabación se envía a OpenAI para transcribirla a texto y las respuestas se envían a OpenAI para convertirlas en audio. El audio no se guarda en Mercadito: se procesa en memoria durante la petición y no se registra ni su contenido ni su transcripción en nuestros registros. La voz es opcional: el asistente funciona igual escribiendo.',
      ],
    },
    {
      title: 'Cookies y almacenamiento local',
      paragraphs: [
        'Usamos almacenamiento del navegador solo para mantener tu sesión, tu tema y el carrito. No usamos cookies de publicidad.',
      ],
    },
    {
      title: 'Tus derechos',
      paragraphs: [
        'Puedes ver y cambiar tus datos desde Mi cuenta, y eliminar tu cuenta cuando quieras. Para cualquier otra solicitud escríbenos a ' +
          CONTACT_EMAIL +
          '.',
      ],
    },
  ],
};

export interface FaqGroup {
  title: string;
  items: { q: string; a: string }[];
}

export const HELP_FAQ: FaqGroup[] = [
  {
    title: 'Comprar',
    items: [
      { q: '¿Cómo hago un pedido?', a: 'Agrega productos al carrito, inicia sesión y confirma el pedido. Puedes seguir su estado desde Mis pedidos.' },
      { q: '¿Cómo pago?', a: 'Depende del puesto: efectivo al recibir o transferencia con QR. Lo ves al confirmar el pedido.' },
      { q: '¿Puedo cancelar un pedido?', a: 'Sí, mientras el puesto no lo haya confirmado. Hazlo desde Mis pedidos.' },
    ],
  },
  {
    title: 'Vender',
    items: [
      { q: '¿Necesito otra cuenta para vender?', a: 'No. Con tu cuenta eliges “Quiero vender” y completas los datos de tu puesto.' },
      { q: '¿Cómo publico un producto?', a: 'Entra a tu panel, ve a Productos y pulsa Nuevo producto. Añade fotos, precio y stock.' },
    ],
  },
  {
    title: 'Mi cuenta',
    items: [
      { q: '¿Olvidé mi contraseña?', a: 'En el inicio de sesión pulsa “¿Olvidaste tu contraseña?” y te enviaremos un enlace.' },
      { q: '¿Cómo elimino mi cuenta?', a: 'Desde Mi cuenta, en la zona de eliminación. Es permanente.' },
    ],
  },
];
