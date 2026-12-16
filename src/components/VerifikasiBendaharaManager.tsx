import React from 'react';
import { VerifikasiBiayaManager } from './VerifikasiBiayaManager';

type AuthorityManagerProps = Omit<
  React.ComponentProps<typeof VerifikasiBiayaManager>,
  'authorityMode'
>;

export const VerifikasiBendaharaManager: React.FC<AuthorityManagerProps> = (props) => {
  return <VerifikasiBiayaManager {...props} authorityMode="bendahara" />;
};
