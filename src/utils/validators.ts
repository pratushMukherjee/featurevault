import { DataType } from '../models/feature';
import { EntityType } from '../models/featureGroup';

export class ValidationError extends Error {
  public statusCode: number;

  constructor(message: string) {
    super(message);
    this.name = 'ValidationError';
    this.statusCode = 400;
  }
}

export class NotFoundError extends Error {
  public statusCode: number;

  constructor(message: string) {
    super(message);
    this.name = 'NotFoundError';
    this.statusCode = 404;
  }
}

const VALID_DATA_TYPES: DataType[] = ['int', 'float', 'string', 'boolean', 'json'];
const VALID_ENTITY_TYPES: EntityType[] = ['user', 'merchant', 'loan', 'transaction'];

export function validateDataType(dataType: string): dataType is DataType {
  return VALID_DATA_TYPES.includes(dataType as DataType);
}

export function validateEntityType(entityType: string): entityType is EntityType {
  return VALID_ENTITY_TYPES.includes(entityType as EntityType);
}

export function validateRequiredString(value: unknown, fieldName: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new ValidationError(`${fieldName} is required and must be a non-empty string`);
  }
  return value.trim();
}

export function validateOptionalString(value: unknown, fieldName: string): string | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'string') {
    throw new ValidationError(`${fieldName} must be a string`);
  }
  return value.trim();
}

export function validatePositiveInteger(value: unknown, fieldName: string): number {
  const num = typeof value === 'string' ? parseInt(value, 10) : value;
  if (typeof num !== 'number' || !Number.isInteger(num) || num <= 0) {
    throw new ValidationError(`${fieldName} must be a positive integer`);
  }
  return num;
}

export function validateOptionalPositiveInteger(value: unknown, fieldName: string): number | undefined {
  if (value === undefined || value === null) return undefined;
  return validatePositiveInteger(value, fieldName);
}

export function validateFeatureValue(value: unknown, dataType: DataType): string {
  switch (dataType) {
    case 'int': {
      const num = Number(value);
      if (!Number.isInteger(num)) {
        throw new ValidationError(`Value must be an integer for data_type 'int', got: ${value}`);
      }
      return String(num);
    }
    case 'float': {
      const num = Number(value);
      if (isNaN(num)) {
        throw new ValidationError(`Value must be a number for data_type 'float', got: ${value}`);
      }
      return String(num);
    }
    case 'string': {
      return String(value);
    }
    case 'boolean': {
      if (typeof value === 'boolean') return String(value);
      if (value === 'true' || value === 'false') return String(value);
      throw new ValidationError(`Value must be a boolean for data_type 'boolean', got: ${value}`);
    }
    case 'json': {
      if (typeof value === 'object') return JSON.stringify(value);
      if (typeof value === 'string') {
        try {
          JSON.parse(value);
          return value;
        } catch {
          throw new ValidationError(`Value must be valid JSON for data_type 'json', got: ${value}`);
        }
      }
      throw new ValidationError(`Value must be a JSON object or string for data_type 'json', got: ${value}`);
    }
    default:
      throw new ValidationError(`Unknown data_type: ${dataType}`);
  }
}

export function validateFeatureReference(featureRef: string): { groupName: string; featureName: string } {
  const parts = featureRef.split(':');
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    throw new ValidationError(
      `Invalid feature reference '${featureRef}'. Expected format: 'group_name:feature_name'`
    );
  }
  return { groupName: parts[0], featureName: parts[1] };
}

export function validateArray(value: unknown, fieldName: string): unknown[] {
  if (!Array.isArray(value)) {
    throw new ValidationError(`${fieldName} must be an array`);
  }
  if (value.length === 0) {
    throw new ValidationError(`${fieldName} must not be empty`);
  }
  return value;
}
