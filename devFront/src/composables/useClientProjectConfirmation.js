// modified by jinlong.feng at 2026-12-04 客户端工程操作确认统一
import { h } from 'vue';
import { useI18n } from 'vue-i18n';
import { ElMessageBox } from 'element-plus';
import { t } from '@/i18n/index.js';

const messages = {
  zh: {
    selected: '已选工程（{count}）',
    delete: '确认后将从当前工程组删除下列工程。已部署的 App 保留在节点上。',
    clientUpdate: '将上传最新工程内容，并向关联的已部署 App 下发部署任务。多个实例可能一起更新。请到运维中心查看各节点的执行结果。工程需先部署才能更新。',
    // modified by jinlong.feng at 2026-12-04 智能客户端更新自动重新部署
    smartUpdate: '将最新发布版本自动重新部署到本工程所有已部署且版本落后的 App。有新草稿时会先发布。正在运行的 App 将短暂重启，已停止的 App 保持停止。',
    // end
    clientUnpublish: '将撤销当前发布版本，工程回到未发布状态。节点上已部署的 App 保留现有版本和运行状态。再次部署此版本前，需要重新发布。',
    smartUnpublish: '将撤销本工程的所有已发布版本，并保留草稿。已部署的 App 保留现有版本和运行状态。再次部署前，需要重新发布。',
  },
  en: {
    selected: 'Selected projects ({count})',
    delete: 'These projects will be deleted from the current group. Deployed apps stay on their nodes.',
    clientUpdate: 'Upload the latest project and send deployment jobs to its deployed apps. Multiple instances may update. Check each node’s result in Operations Center. The project must be deployed first.',
    // modified by jinlong.feng at 2026-12-04 智能客户端更新自动重新部署
    smartUpdate: 'Publish any new draft and redeploy the latest version to every out-of-date deployed app in this project. Running apps briefly restart. Stopped apps remain stopped.',
    // end
    clientUnpublish: 'Withdraw the current release and mark the project unpublished. Deployed apps keep their installed version and running state. Publish again before deploying this version.',
    smartUnpublish: 'Withdraw all releases and keep the draft. Deployed apps keep their installed version and running state. Publish again before deploying.',
  },
  ja: {
    selected: '選択したプロジェクト（{count} 件）',
    delete: '以下のプロジェクトを現在のグループから削除します。デプロイ済みのアプリはノードに残ります。',
    clientUpdate: '最新の内容をアップロードし、関連するデプロイ済みアプリにデプロイ指示を送ります。複数のインスタンスが更新される場合があります。各ノードの結果は運用センターで確認できます。更新には事前のデプロイが必要です。',
    // modified by jinlong.feng at 2026-12-04 智能客户端更新自动重新部署
    smartUpdate: '最新の下書きを公開し、このプロジェクトで旧版を使用しているデプロイ済みの全アプリを更新します。稼働中のアプリは一時的に再起動し、停止中のアプリは停止したままです。',
    // end
    clientUnpublish: '現在の公開版を取り消し、プロジェクトを未公開に戻します。デプロイ済みアプリのバージョンと稼働状態は維持されます。この版を再デプロイするには再公開してください。',
    smartUnpublish: 'すべての公開版を取り消し、下書きを保持します。デプロイ済みアプリのバージョンと稼働状態は維持されます。再デプロイするには再公開してください。',
  },
  ko: {
    selected: '선택한 프로젝트 ({count}개)',
    delete: '현재 그룹에서 다음 프로젝트를 삭제합니다. 배포된 앱은 노드에 유지됩니다.',
    clientUpdate: '최신 프로젝트를 업로드하고 연결된 배포 앱에 배포 작업을 보냅니다. 여러 인스턴스가 함께 업데이트될 수 있습니다. 운영 센터에서 노드별 결과를 확인하세요. 업데이트하려면 먼저 프로젝트를 배포해야 합니다.',
    // modified by jinlong.feng at 2026-12-04 智能客户端更新自动重新部署
    smartUpdate: '새 초안을 게시하고 이 프로젝트에서 이전 버전을 사용하는 모든 배포 앱을 업데이트합니다. 실행 중인 앱은 잠시 재시작하며 중지된 앱은 중지 상태를 유지합니다.',
    // end
    clientUnpublish: '현재 버전의 게시를 취소하고 프로젝트를 미게시 상태로 되돌립니다. 배포된 앱의 버전과 실행 상태는 유지됩니다. 이 버전을 다시 배포하려면 먼저 게시하세요.',
    smartUnpublish: '모든 버전의 게시를 취소하고 초안은 유지합니다. 배포된 앱의 버전과 실행 상태는 유지됩니다. 다시 배포하려면 먼저 게시하세요.',
  },
};

export function useClientProjectConfirmation(kind) {
  const { t: message } = useI18n({ useScope: 'local', messages });
  const effects = kind === 'smart'
    ? { update: 'smartUpdate', unpublish: 'smartUnpublish' }
    : { update: 'clientUpdate', unpublish: 'clientUnpublish' };

  return async function confirmProjectAction(action, projects) {
    const selected = message('selected', { count: projects.length });
    const content = h('div', { style: { minWidth: 0, overflowWrap: 'anywhere' } }, [
      h('p', { style: { margin: '0 0 10px' } }, message(effects[action] ?? 'delete')),
      h('strong', selected),
      h('ul', {
        'aria-label': selected,
        tabindex: projects.length > 1 ? 0 : undefined,
        style: { maxHeight: 'min(30vh, 180px)', overflowY: 'auto', paddingInlineStart: '1.4em', margin: '4px 0 0', listStyle: 'disc' },
      }, projects.map(project => h('li', { key: project.guid ?? project.projectId }, project.name))),
    ]);
    try {
      await ElMessageBox.confirm(content, t(action), {
        type: 'warning',
        confirmButtonText: t(action),
        confirmButtonClass: action === 'update' ? '' : 'el-button--danger',
        cancelButtonText: t('cancle'),
      });
      return true;
    } catch (error) {
      if (error === 'cancel' || error === 'close') return false;
      throw error;
    }
  };
}
// end
