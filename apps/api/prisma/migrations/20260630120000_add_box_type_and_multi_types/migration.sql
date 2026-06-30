-- AlterEnum
ALTER TYPE "PropertyType" ADD VALUE 'BOX';

-- AlterTable
ALTER TABLE "sites" DROP COLUMN "type",
ADD COLUMN     "types" "PropertyType"[] DEFAULT ARRAY['AUTRE']::"PropertyType"[];

