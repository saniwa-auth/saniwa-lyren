const pascalName = (name: string): string =>
  name
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join("");

type TableField = { readonly record: string; readonly field: string };

export const typescriptName = (name: string): string => {
  const pascal = pascalName(name);
  return pascal.charAt(0).toLowerCase() + pascal.slice(1);
};

export const typescriptReadName = ({ record, field }: TableField): string =>
  `${typescriptName(record)}${pascalName(field)}At`;

export const rustTypeName = (name: string): string => pascalName(name);

export const rustVariantName = (type: string, constructor: string): string =>
  `${pascalName(type)}::${pascalName(constructor)}`;

export const rustReadName = ({ record, field }: TableField): string => `${record}_${field}_at`;

export const BLOOD_NAMESPACE = "saniwa_lyren_exchange";

export const bloodTypeName = (name: string): string => pascalName(name);

export const bloodVariantPattern = (constructor: string): string => `.${pascalName(constructor)}`;

export const bloodVariantName = (type: string, constructor: string): string =>
  `${bloodTypeName(type)}${bloodVariantPattern(constructor)}`;

export const bloodReadName = ({ record, field }: TableField): string => `${record}_${field}_at`;
