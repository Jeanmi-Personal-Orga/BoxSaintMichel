'use client';

import type { CompanyEmailDetail } from '@loumybox/shared';
import { Download, FileText, Image as ImageIcon, Paperclip } from 'lucide-react';
import { fileUrl } from '@/lib/api';
import { attachmentsLabel } from '@/lib/emails';
import { fileSize } from '@/lib/upload';

/**
 * Pièces jointes d'un email reçu (W18) : téléchargeables ici, et rangées parmi les documents du
 * box et du locataire avec l'email. Celles qui n'ont pas été gardées sont nommées.
 */
export function EmailAttachments({
  email,
  companyId,
}: {
  email: CompanyEmailDetail;
  companyId: string;
}) {
  const { attachments, droppedAttachments } = email;
  if (attachments.length === 0 && droppedAttachments.length === 0) return null;
  const filed = Boolean(email.unit || email.tenant);
  return (
    <section aria-label="Pièces jointes" className="flex flex-col gap-2">
      {attachments.length > 0 ? (
        <>
          <h3 className="flex items-center gap-1.5 text-[13px] leading-5 font-medium">
            <Paperclip className="size-4" strokeWidth={1.5} aria-hidden />
            {attachmentsLabel(attachments.length)}
          </h3>
          <ul className="flex flex-col divide-y rounded-card border bg-card">
            {attachments.map((a) => {
              const Icon = a.mimeType === 'application/pdf' ? FileText : ImageIcon;
              const name = a.fileName ?? 'Pièce jointe';
              return (
                <li key={a.id}>
                  <a
                    href={fileUrl(`/companies/${companyId}/documents/${a.id}/file`)}
                    aria-label={`Télécharger : ${name}`}
                    className="flex items-center gap-3 px-4 py-3 hover:bg-muted/40"
                  >
                    <Icon
                      className="size-5 shrink-0 text-muted-foreground"
                      strokeWidth={1.5}
                      aria-hidden
                    />
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate text-[14px] leading-5">{name}</span>
                      <span className="text-[12px] leading-4 text-muted-foreground">
                        {fileSize(a.sizeBytes)}
                      </span>
                    </span>
                    <Download
                      className="size-4 shrink-0 text-muted-foreground"
                      strokeWidth={1.5}
                      aria-hidden
                    />
                  </a>
                </li>
              );
            })}
          </ul>
          <p className="text-[12px] leading-4 text-muted-foreground">
            {filed
              ? `${attachments.length > 1 ? 'Rangées' : 'Rangée'} avec l’email, parmi les documents du box et du locataire.`
              : `Rangez l’email pour ${attachments.length > 1 ? 'les' : 'la'} retrouver parmi les documents du box et du locataire.`}
          </p>
        </>
      ) : null}
      {droppedAttachments.length > 0 ? (
        <p className="rounded-md bg-sand-soft px-4 py-3 text-[13px] leading-5">
          {droppedAttachments.length > 1 ? 'Pièces jointes non gardées' : 'Pièce jointe non gardée'}{' '}
          : {droppedAttachments.join(', ')}. Loumybox garde les PDF et les photos de 10 Mo au plus ;
          demandez un autre format à l’expéditeur si besoin.
        </p>
      ) : null}
    </section>
  );
}
