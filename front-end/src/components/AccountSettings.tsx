import React from 'react';
import { useAccount } from './AccountProvider';

export default function AccountSettings() {
  const account = useAccount();
  if (!account) return null;

  return <section aria-labelledby="cc-account-title">
    <div className="cc-account-heading">
      <h3 id="cc-account-title">Account &amp; sync</h3>
      {account.status && <span role="status">{account.status}</span>}
    </div>
    {account.user ? <>
      <div className="cc-account-session">
        <p>Signed in as <strong>{account.user.name}</strong>.</p>
        <button className="cc-text-button" disabled={account.busy} onClick={account.logout}>Sign out</button>
      </div>
    </> : <>
      <p>Sign in with Heimdall to sync your lists, saved screenings and preferences across devices.</p>
      <button className="cc-primary" disabled={account.busy} onClick={account.login}>Sign in with Heimdall</button>
    </>}
    {account.error && <p className="cc-error" role="alert">{account.error}</p>}
  </section>;
}
