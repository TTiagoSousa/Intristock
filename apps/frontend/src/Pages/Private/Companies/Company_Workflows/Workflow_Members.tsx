import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import Confirm_Popover from '../../../../Components/Confirm_Popover/Confirm_Popover';
import Global_Dropdown from '../../../../Components/Inputs/Global_Dropdown/Global_Dropdown';
import Simple_Button from '../../../../Components/Buttons/Simple_Button/Simple_Button';
import * as Icon from '../../../../Imports/icons';
import { useAlert } from '../../../../Contexts/Alert_Context';
import { getErrorMessage } from '../../../../Hooks/useAsyncRequest';
import {
  WORKFLOW_ROLES,
  type Workflow_Detail,
  type Workflow_Member,
  type Workflow_Options,
  type Workflow_Role,
} from '../../../../Hooks/Workflows/workflowTypes';

interface Workflow_Members_Props {
  workflow: Workflow_Detail;
  options: Workflow_Options;
  onAdd: (userId: string, role: Workflow_Role) => Promise<unknown>;
  onUpdate: (memberId: string, role: Workflow_Role) => Promise<unknown>;
  onRemove: (memberId: string) => Promise<unknown>;
}

/**
 * Quem está no workflow e com que papel. Só os owners mexem; o último owner não sai
 * nem deixa de o ser. Quem gere os workflows da empresa (e o dono) conta como owner
 * sem estar na lista.
 */
const Workflow_Members = ({ workflow, options, onAdd, onUpdate, onRemove }: Workflow_Members_Props) => {
  const { t } = useTranslation();
  const { setAlert } = useAlert();
  const canManage = workflow.can.manage;
  const [userId, setUserId] = useState('');
  const [role, setRole] = useState<Workflow_Role>('viewer');
  const [removing, setRemoving] = useState<Workflow_Member | null>(null);
  const owners = workflow.members.filter((member) => member.role === 'owner').length;

  const fail = (reason: unknown) => setAlert({ open: true, type: 'error', message: getErrorMessage(reason) });
  const available = options.users.filter((user) => !workflow.members.some((member) => member.user.id === user.id));
  const roleOptions = WORKFLOW_ROLES.map((item) => ({ value: item, label: t(`workflows.roles.${item}`) }));

  return (
    <div className="Page_Card Workflow_Members">
      <div className="Card_Header">
        <div className="Card_Header_Text">
          <span className="Card_Title">{t('workflows.members.title')}</span>
          <span className="Card_Subtitle">{t('workflows.members.intro')}</span>
        </div>
      </div>
      <div className="Page_Table_Scroll">
        <table className="Page_Table">
          <thead>
            <tr>
              <th>{t('workflows.members.person')}</th>
              <th className="Workflow_Role_Col">{t('workflows.members.role')}</th>
              <th>{t('workflows.members.access')}</th>
              {canManage && <th />}
            </tr>
          </thead>
          <tbody>
            {workflow.members.map((member) => {
              const lastOwner = member.role === 'owner' && owners <= 1;
              return (
                <tr key={member.id}>
                  <td>
                    <div className="Workflow_List_Name">{member.user.fullName}</div>
                    <div className="Dim Workflow_List_Sub">{member.user.email}</div>
                  </td>
                  <td>
                    {canManage && !lastOwner ? (
                      <Global_Dropdown
                        value={member.role}
                        onChange={(value) => onUpdate(member.id, value as Workflow_Role).catch(fail)}
                        options={roleOptions}
                      />
                    ) : (
                      <span className="Pill">{t(`workflows.roles.${member.role}`)}</span>
                    )}
                  </td>
                  <td className="Dim Workflow_Role_Hint">{t(`workflows.roleHints.${member.role}`)}</td>
                  {canManage && (
                    <td className="Right">
                      {!lastOwner && (
                        <div className="Row_Actions">
                          <button
                            type="button"
                            className="Row_Action Danger"
                            aria-label={t('workflows.members.remove')}
                            title={t('workflows.members.remove')}
                            onClick={() => setRemoving(member)}
                          >
                            <Icon.Trash />
                          </button>
                        </div>
                      )}
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {canManage && (
        <div className="Card_Footer Workflow_Member_Add">
          <Global_Dropdown
            value={userId}
            placeholder={available.length ? t('workflows.members.pickPerson') : t('workflows.members.nobodyLeft')}
            disabled={!available.length}
            onChange={(value) => setUserId(String(value))}
            options={available.map((user) => ({ value: user.id, label: `${user.fullName} · ${user.email}` }))}
          />
          <Global_Dropdown value={role} onChange={(value) => setRole(value as Workflow_Role)} options={roleOptions} />
          <Simple_Button
            text={t('workflows.members.add')}
            small
            auto
            disabled={!userId}
            onClick={() =>
              void onAdd(userId, role)
                .then(() => setUserId(''))
                .catch(fail)
            }
          />
        </div>
      )}

      {removing && (
        <Confirm_Popover
          title={t('workflows.members.removeTitle')}
          message={t('workflows.members.removeConfirm', { name: removing.user.fullName })}
          confirmText={t('workflows.members.remove')}
          onClose={() => setRemoving(null)}
          onConfirm={async () => {
            try {
              await onRemove(removing.id);
              setRemoving(null);
            } catch (reason) {
              fail(reason);
            }
          }}
        />
      )}
    </div>
  );
};

export default Workflow_Members;
