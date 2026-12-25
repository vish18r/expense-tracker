import React from 'react';
import {AppText as Text} from '../ui/AppText';
import {Sheet} from '../ui/kit';
import Button from './Button';
import {closePersonalNotice, usePersonalNotice} from '../personalNotice';

/** Shows the latest personal-transactions message in the app's standard sheet (same look as other popups). */
export default function PersonalNoticeHost() {
  const notice = usePersonalNotice();
  return (
    <Sheet visible={!!notice} onClose={closePersonalNotice} title={notice?.title}>
      {notice?.body ? <Text style={{marginBottom: 16}}>{notice.body}</Text> : null}
      <Button label="OK" onPress={closePersonalNotice} />
    </Sheet>
  );
}
