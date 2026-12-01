import swaggerJSDoc from "swagger-jsdoc";

import { fileURLToPath } from "node:url";

const options = {
  definition: {
    openapi: "3.0.0",
    info: {
      title: "PressGo API",
      version: "1.0.0",
      description: "API documentation for the PressGo laundry aggregation backend.",
    },
    servers: [
      {
        url: "/",
        description: "Current API host",
      },
    ],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: "http",
          scheme: "bearer",
          bearerFormat: "JWT",
        },
      },
    },
  },
  apis: [fileURLToPath(new URL("../routes/*.js", import.meta.url))],
};

const swaggerSpec = swaggerJSDoc(options);

export default swaggerSpec;
