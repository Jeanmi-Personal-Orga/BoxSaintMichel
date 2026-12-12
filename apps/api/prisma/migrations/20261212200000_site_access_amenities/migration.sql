-- CreateEnum
CREATE TYPE "SiteAccessDays" AS ENUM ('EVERY_DAY', 'MON_SAT', 'MON_FRI');

-- CreateEnum
CREATE TYPE "SiteAmenity" AS ENUM ('CODE_GATE', 'VIDEO_SURVEILLANCE', 'LIGHTING', 'VEHICLE_ACCESS', 'TROLLEYS', 'POWER_OUTLET');

-- AlterTable
ALTER TABLE "Site" ADD COLUMN     "accessClosesAt" TEXT,
ADD COLUMN     "accessDays" "SiteAccessDays",
ADD COLUMN     "accessOpensAt" TEXT,
ADD COLUMN     "amenities" "SiteAmenity"[] DEFAULT ARRAY[]::"SiteAmenity"[];
