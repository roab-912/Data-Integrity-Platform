/* Minimal OpenAPI 3.0 type definitions — just enough for our spec */
export namespace OpenAPIV3 {
  export interface SecuritySchemeObject {
    type: "apiKey" | "http" | "oauth2" | "openIdConnect";
    in?: "header" | "query" | "cookie";
    name?: string;
    description?: string;
  }

  export interface ComponentsObject {
    securitySchemes?: Record<string, SecuritySchemeObject>;
    schemas?: Record<string, SchemaObject>;
  }

  export interface Document {
    openapi: string;
    info: { title: string; version: string; description?: string };
    servers?: { url: string; description?: string }[];
    components?: ComponentsObject;
    security?: Record<string, string[]>[];
    paths: Record<string, PathItemObject>;
  }

  export interface PathItemObject {
    get?: OperationObject;
    post?: OperationObject;
    put?: OperationObject;
    delete?: OperationObject;
    patch?: OperationObject;
  }

  export interface OperationObject {
    tags?: string[];
    summary?: string;
    description?: string;
    security?: Record<string, string[]>[];
    parameters?: ParameterObject[];
    requestBody?: RequestBodyObject;
    responses: Record<string, ResponseObject>;
  }

  export interface ParameterObject {
    name: string;
    in: "query" | "path" | "header" | "cookie";
    required?: boolean;
    schema: SchemaObject;
    description?: string;
    example?: unknown;
  }

  export interface RequestBodyObject {
    required?: boolean;
    content: Record<string, MediaTypeObject>;
  }

  export interface ResponseObject {
    description: string;
    content?: Record<string, MediaTypeObject>;
    headers?: Record<string, HeaderObject>;
  }

  export interface HeaderObject {
    schema: SchemaObject;
    description?: string;
  }

  export interface MediaTypeObject {
    schema: SchemaObject;
  }

  export interface ReferenceObject {
    $ref: string;
    description?: string;
  }

  export interface SchemaObject {
    type?: string;
    format?: string;
    properties?: Record<string, SchemaObject | ReferenceObject>;
    items?: SchemaObject | ReferenceObject;
    required?: string[];
    enum?: string[];
    example?: unknown;
    nullable?: boolean;
    minimum?: number;
    maximum?: number;
    minLength?: number;
    maxLength?: number;
    maxItems?: number;
    default?: unknown;
    description?: string;
    additionalProperties?: boolean | SchemaObject;
    $ref?: string;
  }
}
